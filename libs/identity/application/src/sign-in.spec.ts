import { SequentialIds } from '@food-drive/shared-application/testing';
import { describe, expect, it } from 'vitest';
import { CreateAccount, SignIn } from './index.js';
import { InMemoryAccountRepository, ReversibleHasher } from './testing/index.js';

const RIGHT = { login: 'agen', password: 'correct horse' };

/** One account, whose login is agen. */
async function setup() {
  const accounts = new InMemoryAccountRepository();
  const hasher = new ReversibleHasher();
  await new CreateAccount(accounts, hasher, new SequentialIds('account')).execute(RIGHT);
  return { hasher, signIn: new SignIn(accounts, hasher) };
}

describe('SignIn', () => {
  it('knows the account by its login and its password', async () => {
    const { signIn } = await setup();

    expect(await signIn.execute(RIGHT)).toEqual({ accountId: 'account-1' });
    expect(await signIn.execute({ ...RIGHT, login: ' AGEN ' })).toEqual({ accountId: 'account-1' });
  });

  it.each([
    ['a wrong password', { ...RIGHT, password: 'battery staple' }],
    ['other capitals in the password', { ...RIGHT, password: 'Correct horse' }],
    ['a password that nobody could have chosen', { ...RIGHT, password: '' }],
    ['an unknown login', { ...RIGHT, login: 'tonneins' }],
    ['a text that cannot be a login', { ...RIGHT, login: '' }],
  ])('refuses %s in the same words, after the same work', async (_, command) => {
    const { hasher, signIn } = await setup();

    await expect(signIn.execute(command)).rejects.toMatchObject({
      code: 'sign-in-refused',
      message: 'The login or the password is wrong.',
    });
    expect(hasher.checks).toBe(1);
  });
});
