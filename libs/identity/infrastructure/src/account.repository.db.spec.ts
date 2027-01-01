import type { AccountRepository } from '@food-drive/identity-application';
import { InMemoryAccountRepository } from '@food-drive/identity-application/testing';
import { Account, type AccountSnapshot, Login } from '@food-drive/identity-domain';
import { createTestDatabase, type TestDatabase } from '@food-drive/shared-infrastructure/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaAccountRepository, PrismaCenters } from './index.js';

let test: TestDatabase;
beforeAll(async () => {
  test = await createTestDatabase();
});
beforeEach(() => test.query('TRUNCATE identity.account CASCADE'));
afterAll(() => test.drop());

const agen: AccountSnapshot = {
  id: 'account-1',
  login: 'agen',
  passwordHash: '$argon2id$one',
  role: { kind: 'center', centerId: 'center-1' },
  active: true,
};
const first: AccountSnapshot = {
  ...agen,
  id: 'account-9',
  login: 'first',
  role: { kind: 'administrator' },
};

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

  it('keep their changes, and the others stay as they are', async () => {
    const tonneins: AccountSnapshot = {
      ...agen,
      id: 'account-2',
      login: 'tonneins',
      role: { kind: 'center', centerId: 'center-2' },
    };
    await accounts.add(Account.restore(agen));
    await accounts.add(Account.restore(tonneins));
    const account = Account.restore(agen);
    account.deactivate();

    await accounts.save(account);

    expect((await accounts.findById('account-1'))?.toSnapshot()).toEqual({
      ...agen,
      active: false,
    });
    expect((await accounts.findById('account-2'))?.toSnapshot()).toEqual(tonneins);
    expect(await accounts.findById('account-3')).toBeUndefined();
  });

  it('never share a login, and the first one stays as it is', async () => {
    await accounts.add(Account.restore(agen));

    await expect(
      accounts.add(Account.restore({ ...agen, id: 'account-2', passwordHash: 'other' })),
    ).rejects.toMatchObject({ code: 'login-taken' });
    expect((await accounts.findByLogin(Login.create('agen')))?.toSnapshot()).toEqual(agen);
  });

  it('are one for each center, even once deactivated', async () => {
    await accounts.add(Account.restore({ ...agen, active: false }));

    await expect(
      accounts.add(Account.restore({ ...agen, id: 'account-2', login: 'agen-2' })),
    ).rejects.toMatchObject({ code: 'center-has-account' });
    expect(await accounts.findById('account-2')).toBeUndefined();
  });

  it('have one administrator, and say why a second one is refused', async () => {
    await accounts.add(Account.restore(agen));
    await accounts.add(Account.restore({ ...first, active: false }));

    await expect(
      accounts.add(Account.restore({ ...first, id: 'account-8', login: 'second' })),
    ).rejects.toMatchObject({ code: 'administrator-exists' });
    await expect(
      accounts.add(Account.restore({ ...first, id: 'account-8', login: 'agen' })),
    ).rejects.toMatchObject({ code: 'login-taken' });
    expect(await accounts.findById('account-8')).toBeUndefined();
  });
});

it.each([
  ['administrator', first, 'administrator-exists'],
  ['account of a center', agen, 'center-has-account'],
])('keeps one %s when several are added at the same instant', async (_, account, code) => {
  const accounts = new PrismaAccountRepository(test.database);

  const outcomes = await Promise.all(
    Array.from({ length: 6 }, (_, turn) =>
      accounts
        .add(Account.restore({ ...account, id: `account-${turn}`, login: `login-${turn}` }))
        .then(
          () => 'done',
          (error: { code?: string }) => error.code,
        ),
    ),
  );

  expect(outcomes.filter((outcome) => outcome === 'done')).toHaveLength(1);
  expect(outcomes.filter((outcome) => outcome === code)).toHaveLength(5);
  expect(await test.query('SELECT id FROM identity.account')).toHaveLength(1);
});

it.each([
  ['a center without its id', "'center', NULL"],
  ['an administrator of one center', "'administrator', 'center-1'"],
])('the database refuses %s', async (_, values) => {
  await expect(
    test.query(`INSERT INTO identity.account (id, login, password_hash, role, center_id)
      VALUES ('account-1', 'agen', 'hash', ${values})`),
  ).rejects.toThrow('account_center_check');
});

it('only knows the centers of the directory', async () => {
  await test.query("INSERT INTO directory.center (id, name) VALUES ('center-1', 'Center 1')");
  const centers = new PrismaCenters(test.database);

  expect([await centers.exists('center-1'), await centers.exists('center-2')]).toEqual([
    true,
    false,
  ]);
});
