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

const { call, logged } = useRunningApi(() => ({ database: test.database }));
const signIn = async (body: unknown) => {
  const response = await call('/api/session', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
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
