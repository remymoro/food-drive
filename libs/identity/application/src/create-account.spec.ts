import { SequentialIds } from '@food-drive/shared-application/testing';
import { describe, expect, it } from 'vitest';
import { CreateAccount } from './index.js';
import { InMemoryAccountRepository, ReversibleHasher } from './testing/index.js';

function setup() {
  const accounts = new InMemoryAccountRepository();
  const create = new CreateAccount(
    accounts,
    new ReversibleHasher(),
    new SequentialIds('account'),
  );
  return { accounts, create };
}

describe('CreateAccount', () => {
  it('keeps the login and the hash of the password, never the password', async () => {
    const { accounts, create } = setup();

    expect(await create.execute({ login: 'Agen', password: 'correct horse' })).toBe('account-1');

    expect(accounts.all()).toEqual([
      { id: 'account-1', login: 'agen', passwordHash: 'hash of correct horse', active: true },
    ]);
  });

  it('refuses a login already taken, whatever its capitals', async () => {
    const { accounts, create } = setup();
    await create.execute({ login: 'agen', password: 'correct horse' });

    await expect(
      create.execute({ login: 'AGEN', password: 'battery staple' }),
    ).rejects.toMatchObject({ code: 'login-taken' });
    expect(accounts.all()).toHaveLength(1);
  });

  it.each([
    ['login-invalid', { login: 'a', password: 'correct horse' }],
    ['password-too-short', { login: 'agen', password: 'too short' }],
  ])('creates nothing when it refuses with %s', async (code, command) => {
    const { accounts, create } = setup();

    await expect(create.execute(command)).rejects.toMatchObject({ code });
    expect(accounts.all()).toEqual([]);
  });
});
