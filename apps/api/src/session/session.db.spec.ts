import { Controller, Get } from '@nestjs/common';
import { CreateAccount } from '@food-drive/identity-application';
import { Argon2PasswordHasher, PrismaAccountRepository } from '@food-drive/identity-infrastructure';
import { SequentialIds } from '@food-drive/shared-application/testing';
import { createTestDatabase, type TestDatabase } from '@food-drive/shared-infrastructure/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { useRunningApi } from '../testing/running-api.js';

const RIGHT = { login: 'agen', password: 'correct horse' };
let test: TestDatabase;

beforeAll(async () => {
  test = await createTestDatabase();
  await new CreateAccount(
    new PrismaAccountRepository(test.database),
    new Argon2PasswordHasher(),
    new SequentialIds('account'),
  ).execute(RIGHT);
});
afterAll(() => test.drop());

@Controller('api/trial')
class TrialController {
  @Get('forgotten')
  forgotten(): string {
    return 'reached';
  }
}

const { call } = useRunningApi(() => ({
  database: test.database,
  controllers: [TrialController],
}));
const signIn = (body = RIGHT) =>
  call('/api/session', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
/** What the browser sends back afterwards. */
const cookieOf = (response: Response) => response.headers.getSetCookie()[0]?.split(';')[0] ?? '';
const read = async (cookie: string, path = '/api/session') => {
  const response = await call(path, { headers: { cookie } });
  return [response.status, await response.json()];
};
const NOT_SIGNED_IN = [401, { code: 'not-signed-in' }];

describe('the session', () => {
  it('stays in a cookie that no script and no other site can use', async () => {
    const before = Date.now();
    const [cookie = '', ...others] = (await signIn()).headers.getSetCookie();

    expect(others).toEqual([]);
    const [pair, ...attributes] = cookie.split('; ');
    expect(pair).toMatch(/^__Host-session=[\w-]{43}$/);
    const expires = attributes.find((attribute) => attribute.startsWith('Expires=')) ?? '';
    expect(attributes.filter((attribute) => attribute !== expires).sort()).toEqual([
      'HttpOnly',
      'Path=/',
      'SameSite=Strict',
      'Secure',
    ]);
    const hours = (Date.parse(expires.slice('Expires='.length)) - before) / 3_600_000;
    expect(hours).toBeCloseTo(12, 1);
  });

  it('says who is signed in', async () => {
    expect(await read(cookieOf(await signIn()))).toEqual([200, { login: 'agen' }]);
  });

  it('is not opened by a refusal', async () => {
    const response = await signIn({ ...RIGHT, password: 'battery staple' });

    expect(response.headers.getSetCookie()).toEqual([]);
  });

  it.each(['', '__Host-session=invented', '__Host-session='])(
    'does not exist with the cookie %j',
    async (cookie) => {
      expect(await read(cookie)).toEqual(NOT_SIGNED_IN);
    },
  );

  it('ends by itself, whatever the browser still sends', async () => {
    const cookie = cookieOf(await signIn());
    await test.query(`UPDATE identity.session SET expires_at = now() - interval '1 second'`);

    expect(await read(cookie)).toEqual(NOT_SIGNED_IN);
  });

  it('does not open a route that nobody thought about', async () => {
    const cookie = cookieOf(await signIn());

    expect(await read(cookie, '/api/trial/forgotten')).toEqual([403, { code: 'not-allowed' }]);
  });
});
