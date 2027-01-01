import { CreateAccount } from '@food-drive/identity-application';
import { InMemoryCenters } from '@food-drive/identity-application/testing';
import { Argon2PasswordHasher, PrismaAccountRepository } from '@food-drive/identity-infrastructure';
import { SequentialIds } from '@food-drive/shared-application/testing';
import { createTestDatabase, type TestDatabase } from '@food-drive/shared-infrastructure/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { useRunningApi } from '../testing/running-api.js';

const password = 'correct horse';
/** Far away for the clock of the machine: a food drive never starts in the past. */
const drive = { name: 'Drive 2099', startDay: '2099-02-05', endDay: '2099-03-15' };
let test: TestDatabase;

beforeAll(async () => {
  test = await createTestDatabase();
  await test.query(`INSERT INTO directory.center VALUES ('north', 'North')`);
  const create = new CreateAccount(
    new PrismaAccountRepository(test.database),
    new Argon2PasswordHasher(),
    new SequentialIds('account'),
    new InMemoryCenters(['north']),
  );
  await create.execute({ login: 'admin', password, role: { kind: 'administrator' } });
  await create.execute({ login: 'north', password, role: { kind: 'center', centerId: 'north' } });
});
beforeEach(() => test.query('DELETE FROM food_drive.food_drive'));
afterAll(() => test.drop());

const { call } = useRunningApi(() => ({ database: test.database }));

async function send(login: string, method: string, path: string, body: unknown) {
  const headers = { 'content-type': 'application/json' };
  const signedIn = await call('/api/session', {
    method: 'POST',
    headers,
    body: JSON.stringify({ login, password }),
  });
  const cookie = signedIn.headers.getSetCookie()[0]?.split(';')[0] ?? '';
  const response = await call(path, {
    method,
    headers: { ...headers, cookie },
    body: JSON.stringify(body),
  });
  const text = await response.text();
  return [response.status, text === '' ? undefined : JSON.parse(text)] as const;
}
const create = (body: unknown = drive, login = 'admin') =>
  send(login, 'POST', '/api/food-drives', body);
const created = async () => ((await create())[1] as { id: string }).id;
const stored = () =>
  test.query(
    'SELECT name, start_day::text, end_day::text, status FROM food_drive.food_drive',
  );

describe('the administrator', () => {
  it('creates a food drive, in preparation', async () => {
    const [status, body] = await create();

    expect([status, body]).toEqual([201, { id: expect.any(String) }]);
    expect(await stored()).toEqual([
      { name: 'Drive 2099', start_day: '2099-02-05', end_day: '2099-03-15', status: 'preparation' },
    ]);
  });

  it('changes its name and its dates', async () => {
    const id = await created();
    const change = { name: 'Spring', startDay: '2099-03-01', endDay: '2099-03-20' };

    expect(await send('admin', 'PUT', `/api/food-drives/${id}`, change)).toEqual([204, undefined]);

    expect(await stored()).toMatchObject([
      { name: 'Spring', start_day: '2099-03-01', end_day: '2099-03-20' },
    ]);
  });

  it('is refused a second food drive in the same year', async () => {
    await create();

    expect(await create()).toEqual([422, { code: 'food-drive-year-taken' }]);
  });

  it.each([
    ['a missing date', { name: 'Drive', startDay: '2099-02-05' }],
    ['a field too many', { ...drive, status: 'running' }],
    ['a number', { ...drive, name: 2099 }],
  ])('is refused %s', async (_, body) => {
    expect(await create(body)).toEqual([400, { code: 'request-invalid' }]);
    expect(await stored()).toEqual([]);
  });
});

describe('a center', () => {
  it('neither creates nor changes a food drive', async () => {
    expect((await create(drive, 'north'))[0]).toBe(403);
    const id = await created();

    const [status] = await send('north', 'PUT', `/api/food-drives/${id}`, {
      ...drive,
      name: 'Mine',
    });

    expect(status).toBe(403);
    expect(await stored()).toMatchObject([{ name: 'Drive 2099' }]);
  });
});
