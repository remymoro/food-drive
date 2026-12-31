import { SequentialIds } from '@food-drive/shared-application/testing';
import { describe, expect, it } from 'vitest';
import { CreateAccount, SignIn } from './index.js';
import {
  InMemoryAccountRepository,
  InMemorySignInAttemptRepository,
  ReversibleHasher,
} from './testing/index.js';

const RIGHT = { login: 'agen', password: 'correct horse', address: '192.0.2.1' };
const WRONG = { ...RIGHT, password: 'battery staple' };

/** One account, whose login is agen. */
async function setup() {
  const accounts = new InMemoryAccountRepository();
  const hasher = new ReversibleHasher();
  await new CreateAccount(accounts, hasher, new SequentialIds('account')).execute(RIGHT);
  const attempts = new InMemorySignInAttemptRepository();
  let now = new Date('2027-02-06T10:00:00Z');
  const clock = { now: () => now };
  return {
    hasher,
    attempts,
    signIn: new SignIn(accounts, hasher, attempts, new SequentialIds('attempt'), clock),
    at: (time: string) => {
      now = new Date(`2027-02-06T${time}Z`);
    },
  };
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

describe('too many attempts', () => {
  type SignInSetup = Awaited<ReturnType<typeof setup>>;
  const fail = async ({ signIn }: SignInSetup, times: number, change = {}) => {
    for (let time = 0; time < times; time += 1) {
      await expect(signIn.execute({ ...WRONG, ...change })).rejects.toMatchObject({
        code: 'sign-in-refused',
      });
    }
  };
  const TOO_MANY = { code: 'too-many-attempts' };

  it('stop even the right password, without checking it', async () => {
    const context = await setup();
    await fail(context, 5);
    context.hasher.checks = 0;

    await expect(context.signIn.execute(RIGHT)).rejects.toMatchObject(TOO_MANY);
    expect(context.hasher.checks).toBe(0);
  });

  it('are counted in the same way for a login that does not exist', async () => {
    const context = await setup();
    await fail(context, 5, { login: 'tonneins' });

    await expect(
      context.signIn.execute({ ...WRONG, login: 'Tonneins ' }),
    ).rejects.toMatchObject(TOO_MANY);
  });

  it('do not lock the center out from another place', async () => {
    const context = await setup();
    await fail(context, 5);

    expect(await context.signIn.execute({ ...RIGHT, address: '192.0.2.2' })).toEqual({
      accountId: 'account-1',
    });
  });

  it('are also counted for a place that tries many logins', async () => {
    const context = await setup();
    for (let time = 0; time < 20; time += 1) {
      await fail(context, 1, { login: `login-${time}` });
    }

    await expect(context.signIn.execute(RIGHT)).rejects.toMatchObject(TOO_MANY);
  });

  it('are forgotten 15 minutes later, even for somebody who insisted', async () => {
    const context = await setup();
    await fail(context, 5);
    context.at('10:10:00');
    for (let time = 0; time < 6; time += 1) {
      await expect(context.signIn.execute(RIGHT)).rejects.toMatchObject(TOO_MANY);
    }

    context.at('10:15:01');
    expect(await context.signIn.execute(RIGHT)).toEqual({ accountId: 'account-1' });
  });

  it('do not stay in the store: the next attempt removes the old ones', async () => {
    const context = await setup();
    await fail(context, 2, { login: 'tonneins' });

    context.at('10:15:01');
    await fail(context, 1);

    expect(context.attempts.all().map(({ login }) => login)).toEqual(['agen']);
  });

  it('limits simultaneous wrong passwords without refusing the whole batch', async () => {
    const { hasher, signIn, attempts } = await setup();
    const results = await Promise.allSettled(
      Array.from({ length: 30 }, () => signIn.execute(WRONG)),
    );
    expect(hasher.checks).toBe(5);
    expect(attempts.all()).toHaveLength(5);
    const codes = results.map((result) =>
      result.status === 'rejected' ? (result.reason as { code: string }).code : 'done',
    );
    expect(codes.filter((code) => code === 'sign-in-refused')).toHaveLength(5);
    expect(codes.filter((code) => code === 'too-many-attempts')).toHaveLength(25);
  });

  it('start again from zero after a success', async () => {
    const context = await setup();
    await fail(context, 4);
    await context.signIn.execute(RIGHT);

    await fail(context, 5);
  });
});
