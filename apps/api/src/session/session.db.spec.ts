import { Controller, Get, Post } from '@nestjs/common';
import { CreateAccount, DeactivateAccount } from '@food-drive/identity-application';
import { ACCOUNT_HEADER, sessionSchema } from '@food-drive/identity-contract';
import { InMemoryCenters } from '@food-drive/identity-application/testing';
import { Argon2PasswordHasher, PrismaAccountRepository } from '@food-drive/identity-infrastructure';
import { SequentialIds } from '@food-drive/shared-application/testing';
import { createTestDatabase, type TestDatabase } from '@food-drive/shared-infrastructure/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ForCenter } from '../access/access.js';
import { useRunningApi } from '../testing/running-api.js';

const OFFICE = { accountId: 'account-2', login: 'office', role: 'administrator' };
const AGEN = { accountId: 'account-1', login: 'agen', role: 'center', centerId: 'center-1' };
const RIGHT = { login: 'agen', password: 'correct horse' };
let test: TestDatabase;

beforeAll(async () => {
  test = await createTestDatabase();
  const create = new CreateAccount(
    new PrismaAccountRepository(test.database),
    new Argon2PasswordHasher(),
    new SequentialIds('account'),
    new InMemoryCenters(['center-1']),
  );
  await create.execute({ ...RIGHT, role: { kind: 'center', centerId: 'center-1' } });
  await create.execute({ ...RIGHT, login: 'office', role: { kind: 'administrator' } });
});
afterAll(() => test.drop());

let done: number;

@Controller('api/trial')
class TrialController {
  @ForCenter()
  @Post('act')
  act(): void {
    done += 1;
  }

  @Get('forgotten')
  forgotten(): string {
    return 'reached';
  }
}

const { call } = useRunningApi(() => ({
  database: test.database,
  controllers: [TrialController],
}));
const signIn = (body = RIGHT, cookie = '') =>
  call('/api/session', {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie },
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

  it.each([AGEN, OFFICE])('answers what the contract says, and nothing more, to %j', async (who) => {
    const [, answer] = await read(cookieOf(await signIn({ ...RIGHT, login: who.login })));

    expect(answer).toEqual(who);
    expect(sessionSchema.parse(answer)).toEqual(answer);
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

describe('a request that names the account on the screen', () => {
  const act = async (cookie: string, headers: Record<string, string> = {}) => {
    done = 0;
    const response = await call('/api/trial/act', { method: 'POST', headers: { cookie, ...headers } });
    return [response.status, await response.text(), done];
  };

  it('is done when this account is the one signed in', async () => {
    const cookie = cookieOf(await signIn());

    expect(await act(cookie, { [ACCOUNT_HEADER]: AGEN.accountId })).toEqual([201, '', 1]);
  });

  it.each([AGEN, OFFICE])('does nothing for another account, when %j is signed in', async (who) => {
    const cookie = cookieOf(await signIn({ ...RIGHT, login: who.login }));
    const other = who === AGEN ? OFFICE : AGEN;

    expect(await act(cookie, { [ACCOUNT_HEADER]: other.accountId })).toEqual([
      409,
      '{"code":"account-changed"}',
      0,
    ]);
  });

  it('opens nothing by itself', async () => {
    expect(await act('', { [ACCOUNT_HEADER]: AGEN.accountId })).toEqual([
      401,
      '{"code":"not-signed-in"}',
      0,
    ]);
  });
});

describe('signing out', () => {
  const signOut = (cookie: string) =>
    call('/api/session', { method: 'DELETE', headers: { cookie } });

  it('ends the session for good, and removes the cookie', async () => {
    const cookie = cookieOf(await signIn());

    const response = await signOut(cookie);

    expect(response.status).toBe(204);
    const [removed = ''] = response.headers.getSetCookie();
    expect(removed.split('; ').sort()).toEqual([
      'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
      'HttpOnly',
      'Path=/',
      'SameSite=Strict',
      'Secure',
      '__Host-session=',
    ]);
    expect(await read(cookie)).toEqual(NOT_SIGNED_IN);
  });

  it('leaves the other browsers of the center signed in', async () => {
    const here = cookieOf(await signIn());
    const there = cookieOf(await signIn());

    await signOut(here);

    expect(await read(there)).toEqual([200, AGEN]);
  });

  it.each(['', '__Host-session=invented'])('is no error with the cookie %j', async (cookie) => {
    expect((await signOut(cookie)).status).toBe(204);
  });
});

it('replaces the session of a browser that signs in again, and only on success', async () => {
  const first = cookieOf(await signIn());

  await signIn({ ...RIGHT, password: 'battery staple' }, first);
  expect(await read(first)).toEqual([200, AGEN]);

  const second = cookieOf(await signIn(RIGHT, first));
  expect(await read(first)).toEqual(NOT_SIGNED_IN);
  expect(await read(second)).toEqual([200, AGEN]);
});

describe('a sign-in that fails halfway', () => {
  const count = async (table: string) => (await test.query(`SELECT 1 FROM identity.${table}`)).length;

  it.each(['session', 'security_event'])('leaves nothing when %s cannot be written', async (broken) => {
    const other = broken === 'session' ? 'security_event' : 'session';
    const before = await count(other);
    await test.query(`ALTER TABLE identity.${broken} RENAME TO elsewhere`);

    const response = await signIn();

    await test.query(`ALTER TABLE identity.elsewhere RENAME TO ${broken}`);
    expect([response.status, response.headers.getSetCookie()]).toEqual([500, []]);
    expect(await count(other)).toBe(before);
    expect((await signIn()).status).toBe(204);
  });
});

it('stops a deactivated account from the very next request', async () => {
  const cookie = cookieOf(await signIn());

  await new DeactivateAccount(new PrismaAccountRepository(test.database)).execute('account-1');

  expect(await read(cookie)).toEqual(NOT_SIGNED_IN);
  const response = await signIn();
  expect([response.status, await response.json()]).toEqual([401, { code: 'sign-in-refused' }]);
});
