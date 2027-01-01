import { SequentialIds } from '@food-drive/shared-application/testing';
import { describe, expect, it } from 'vitest';
import { CreateAccount, DeactivateAccount } from './index.js';
import { InMemoryAccountRepository, InMemoryCenters, ReversibleHasher } from './testing/index.js';

const role = { kind: 'center', centerId: 'center-1' } as const;

function setup() {
  const accounts = new InMemoryAccountRepository();
  const create = new CreateAccount(
    accounts,
    new ReversibleHasher(),
    new SequentialIds('account'),
    new InMemoryCenters(['center-1', 'center-2']),
  );
  return { accounts, create };
}

describe('CreateAccount', () => {
  it('keeps the login and the hash of the password, never the password', async () => {
    const { accounts, create } = setup();

    expect(await create.execute({ login: 'Agen', password: 'correct horse', role })).toBe('account-1');

    expect(accounts.all()).toEqual([
      {
        id: 'account-1',
        login: 'agen',
        passwordHash: 'hash of correct horse',
        role: { kind: 'center', centerId: 'center-1' },
        active: true,
      },
    ]);
  });

  it('refuses a login already taken, whatever its capitals', async () => {
    const { accounts, create } = setup();
    await create.execute({ login: 'agen', password: 'correct horse', role });

    await expect(
      create.execute({ login: 'AGEN', password: 'battery staple', role }),
    ).rejects.toMatchObject({ code: 'login-taken' });
    expect(accounts.all()).toHaveLength(1);
  });

  it.each([
    ['login-invalid', { login: 'a', password: 'correct horse' }],
    ['password-too-short', { login: 'agen', password: 'too short' }],
  ])('creates nothing when it refuses with %s', async (code, command) => {
    const { accounts, create } = setup();

    await expect(create.execute({ ...command, role })).rejects.toMatchObject({ code });
    expect(accounts.all()).toEqual([]);
  });

  it('creates one administrator, and never a second one', async () => {
    const { accounts, create } = setup();
    const administrator = { kind: 'administrator' } as const;
    await create.execute({ login: 'agen', password: 'correct horse', role });
    await create.execute({ login: 'first', password: 'correct horse', role: administrator });
    const second = { login: 'second', password: 'battery staple', role: administrator };

    await expect(create.execute(second)).rejects.toMatchObject({ code: 'administrator-exists' });
    await new DeactivateAccount(accounts).execute('account-2');
    await expect(create.execute(second)).rejects.toMatchObject({ code: 'administrator-exists' });

    expect(accounts.all().map(({ login }) => login)).toEqual(['agen', 'first']);
  });

  it('gives one account to each center', async () => {
    const { accounts, create } = setup();
    await create.execute({ login: 'agen', password: 'correct horse', role });

    await expect(
      create.execute({ login: 'agen-2', password: 'battery staple', role }),
    ).rejects.toMatchObject({ code: 'center-has-account' });
    const other = { kind: 'center', centerId: 'center-2' } as const;
    await create.execute({ login: 'tonneins', password: 'battery staple', role: other });

    expect(accounts.all().map(({ login }) => login)).toEqual(['agen', 'tonneins']);
  });

  it('refuses a center that does not exist', async () => {
    const { accounts, create } = setup();
    const nowhere = { kind: 'center', centerId: 'center-3' } as const;

    await expect(
      create.execute({ login: 'agen', password: 'correct horse', role: nowhere }),
    ).rejects.toMatchObject({ code: 'center-not-found' });
    expect(accounts.all()).toEqual([]);
  });
});
