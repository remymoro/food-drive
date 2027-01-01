import { Controller, Get, Post } from '@nestjs/common';
import { CreateAccount } from '@food-drive/identity-application';
import { InMemoryCenters } from '@food-drive/identity-application/testing';
import { Argon2PasswordHasher, PrismaAccountRepository } from '@food-drive/identity-infrastructure';
import { SequentialIds } from '@food-drive/shared-application/testing';
import { createTestDatabase, type TestDatabase } from '@food-drive/shared-infrastructure/testing';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { useRunningApi } from '../testing/running-api.js';
import { SignedIn } from './access.js';

const password = 'correct horse';
const DRIVE = '3f2b8c1e-5d4a-4b6f-9a7e-0c1d2e3f4a5b';
let test: TestDatabase;
let done = 0;

@Controller('api/trial')
class TrialController {
  @SignedIn()
  @Get(':id')
  read(): void {}

  @SignedIn()
  @Post(':foodDriveId/stores/:storeId')
  act(): void {
    done += 1;
  }
}

beforeAll(async () => {
  test = await createTestDatabase();
  const create = new CreateAccount(
    new PrismaAccountRepository(test.database),
    new Argon2PasswordHasher(),
    new SequentialIds('account'),
    new InMemoryCenters(['center-1']),
  );
  await create.execute({ login: 'admin', password, role: { kind: 'administrator' } });
  const role = { kind: 'center', centerId: 'center-1' } as const;
  await create.execute({ login: 'agen', password, role });
});
afterAll(() => test.drop());

const { call } = useRunningApi(() => ({
  database: test.database,
  controllers: [TrialController],
}));
const headers = { 'content-type': 'application/json' };

async function signIn(login: string): Promise<string> {
  const response = await call('/api/session', {
    method: 'POST',
    headers,
    body: JSON.stringify({ login, password }),
  });
  return response.headers.getSetCookie()[0]?.split(';')[0] ?? '';
}
const act = (cookie: string, store = DRIVE) =>
  call(`/api/trial/${DRIVE}/stores/${store}?name=Dupont`, {
    method: 'POST',
    headers: { ...headers, cookie },
    body: JSON.stringify({ reason: 'Dupont is ill' }),
  });
const logged = () =>
  test.query('SELECT type, address, account_id, action FROM identity.security_event ORDER BY id');
beforeEach(() => {
  done = 0;
});

it('writes down what the administrator asks for, without what was typed', async () => {
  const cookie = await signIn('admin');
  const center = await signIn('agen');
  await test.query('TRUNCATE identity.security_event');

  await act(cookie);
  await call(`/api/trial/${DRIVE}`, { headers: { cookie } });
  await act(center);

  expect(done).toBe(2);
  expect(await logged()).toEqual([
    {
      type: 'administrator_acted',
      address: '127.0.0.1',
      account_id: 'account-1',
      action: `POST /api/trial/${DRIVE}/stores/${DRIVE}`,
    },
  ]);
});

it.each(['Jean%20Dupont', `${DRIVE}-Dupont`, '%0ADupont'])(
  'keeps the name of the value instead of %s, which is not an id',
  async (typed) => {
    const cookie = await signIn('admin');
    await test.query('TRUNCATE identity.security_event');

    await act(cookie, typed);

    expect(await logged()).toMatchObject([
      { action: `POST /api/trial/${DRIVE}/stores/:storeId` },
    ]);
  },
);

it('does not let the administrator act when it cannot be written down', async () => {
  const cookie = await signIn('admin');
  await test.query('ALTER TABLE identity.security_event RENAME TO elsewhere');

  const { status } = await act(cookie);

  await test.query('ALTER TABLE identity.elsewhere RENAME TO security_event');
  expect([status, done]).toEqual([500, 0]);
});
