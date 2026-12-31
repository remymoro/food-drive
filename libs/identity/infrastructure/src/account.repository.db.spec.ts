import type { AccountRepository } from '@food-drive/identity-application';
import { InMemoryAccountRepository } from '@food-drive/identity-application/testing';
import { Account, Login } from '@food-drive/identity-domain';
import { createTestDatabase, type TestDatabase } from '@food-drive/shared-infrastructure/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaAccountRepository } from './index.js';

let test: TestDatabase;
beforeAll(async () => {
  test = await createTestDatabase();
});
beforeEach(() => test.query('TRUNCATE identity.account CASCADE'));
afterAll(() => test.drop());

const agen = { id: 'account-1', login: 'agen', passwordHash: '$argon2id$one' };

describe.each([
  ['in memory', () => new InMemoryAccountRepository()],
  ['in PostgreSQL', () => new PrismaAccountRepository(test.database)],
])('the accounts %s', (_, open) => {
  let accounts: AccountRepository;
  beforeEach(() => {
    accounts = open();
  });

  it('are found again by their login', async () => {
    await accounts.add(Account.restore(agen));

    expect((await accounts.findByLogin(Login.create('Agen')))?.toSnapshot()).toEqual(agen);
    expect(await accounts.findByLogin(Login.create('tonneins'))).toBeUndefined();
  });

  it('never share a login, and the first one stays as it is', async () => {
    await accounts.add(Account.restore(agen));

    await expect(
      accounts.add(Account.restore({ ...agen, id: 'account-2', passwordHash: 'other' })),
    ).rejects.toMatchObject({ code: 'login-taken' });
    expect((await accounts.findByLogin(Login.create('agen')))?.toSnapshot()).toEqual(agen);
  });
});
