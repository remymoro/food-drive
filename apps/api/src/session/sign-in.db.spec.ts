import { CreateAccount } from '@food-drive/identity-application';
import { InMemoryCenters } from '@food-drive/identity-application/testing';
import { Argon2PasswordHasher, PrismaAccountRepository } from '@food-drive/identity-infrastructure';
import { SequentialIds } from '@food-drive/shared-application/testing';
import { createTestDatabase, type TestDatabase } from '@food-drive/shared-infrastructure/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { useRunningApi } from '../testing/running-api.js';

const RIGHT = { login: 'agen', password: 'correct horse' };
let test: TestDatabase;

beforeAll(async () => {
  test = await createTestDatabase();
  await new CreateAccount(
    new PrismaAccountRepository(test.database),
    new Argon2PasswordHasher(),
    new SequentialIds('account'),
    new InMemoryCenters(['center-1']),
  ).execute({ ...RIGHT, role: { kind: 'center', centerId: 'center-1' } });
});
beforeEach(() => test.query('TRUNCATE identity.sign_in_attempt'));
afterAll(() => test.drop());

const { call, logged } = useRunningApi(() => ({ database: test.database }));
const signIn = async (body: unknown, headers = {}, api = call) => {
  const response = await api('/api/session', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
  return [response.status, await response.text()];
};

describe('signing in', () => {
  it('works with the right login and password', async () => {
    expect(await signIn(RIGHT)).toEqual([204, '']);
  });

  it('gives the very same answer to a wrong password and to an unknown login', async () => {
    const refused = [401, '{"code":"sign-in-refused"}'];

    expect(await signIn({ ...RIGHT, password: 'battery staple' })).toEqual(refused);
    expect(await signIn({ ...RIGHT, login: 'tonneins' })).toEqual(refused);
    expect(logged).toEqual([]);
  });

  it.each([
    ['nothing', undefined],
    ['a missing password', { login: 'agen' }],
    ['a password that is not a text', { ...RIGHT, password: ['correct horse'] }],
    ['one field too many', { ...RIGHT, role: 'administrator' }],
    ['a list', ['agen', 'correct horse']],
    ['null', null],
  ])('does not even look at %s', async (_, body) => {
    expect(await signIn(body)).toEqual([400, '{"code":"request-invalid"}']);
  });
});

describe('too many attempts', () => {
  const wrong = { ...RIGHT, password: 'battery staple' };
  const tooMany = [429, '{"code":"too-many-attempts"}'];
  const from = (address: string) => ({ 'x-forwarded-for': address });
  const statuses = async (attempts: Promise<unknown[]>[]) =>
    (await Promise.all(attempts)).map(([status]) => status).sort();

  it('are refused, even when they are all sent together', async () => {
    const together = Array.from({ length: 30 }, () => signIn(wrong));

    const refusals = await statuses(together);

    expect(refusals.filter((status) => status === 401).length).toBe(5);
    expect(refusals.filter((status) => status === 429).length).toBe(25);
  });

  it('cannot be hidden by pretending to come from elsewhere', async () => {
    for (let time = 0; time < 5; time += 1) {
      await signIn(wrong, from(`198.51.100.${time}`));
    }

    expect(await signIn(RIGHT, from('198.51.100.9'))).toEqual(tooMany);
  });

  describe('behind one proxy of ours', () => {
    const { call: behindProxy } = useRunningApi(() => ({
      database: test.database,
      trustedProxyHops: 1,
    }));

    it('are counted for the address that the proxy saw, not for the one invented', async () => {
      for (let time = 0; time < 5; time += 1) {
        await signIn(wrong, from(`203.0.113.${time}, 198.51.100.1`), behindProxy);
      }

      expect(await signIn(RIGHT, from('198.51.100.1'), behindProxy)).toEqual(tooMany);
      expect(await signIn(RIGHT, from('198.51.100.2'), behindProxy)).toEqual([204, '']);
    });

    it('are counted together for one home, which has billions of IPv6 addresses', async () => {
      for (let time = 1; time <= 5; time += 1) {
        await signIn(wrong, from(`2001:db8:1:2::${time}`), behindProxy);
      }

      expect(await signIn(RIGHT, from('2001:db8:1:2::9'), behindProxy)).toEqual(tooMany);
      expect(await signIn(RIGHT, from('2001:db8:1:3::9'), behindProxy)).toEqual([204, '']);
    });
  });
});
