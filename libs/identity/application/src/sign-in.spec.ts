import { SequentialIds } from '@food-drive/shared-application/testing';
import { describe, expect, it } from 'vitest';
import { CreateAccount, DeactivateAccount, Identify, OpenSession, RecordSecurityEvent, SignIn } from './index.js';
import {
  InMemoryAccountRepository,
  InMemoryCenters,
  InMemorySecurityLog,
  InMemorySessionRepository,
  InMemorySignInAttemptRepository,
  NoTransaction,
  ReversibleHasher,
} from './testing/index.js';

const RIGHT = { login: 'agen', password: 'correct horse', address: '192.0.2.1' };
const WRONG = { ...RIGHT, password: 'battery staple' };

/** One account, whose login is agen. */
async function setup() {
  const accounts = new InMemoryAccountRepository();
  const hasher = new ReversibleHasher();
  await new CreateAccount(
    accounts,
    hasher,
    new SequentialIds('account'),
    new InMemoryCenters(['center-1']),
  ).execute({
    ...RIGHT,
    role: { kind: 'center', centerId: 'center-1' },
  });
  const sessions = new InMemorySessionRepository();
  const securityLog = new InMemorySecurityLog();
  const attempts = new InMemorySignInAttemptRepository();
  let now = new Date('2027-02-06T10:00:00Z');
  const clock = { now: () => now };
  return {
    hasher,
    attempts,
    securityLog,
    sessions,
    deactivate: new DeactivateAccount(accounts),
    identify: new Identify(sessions, accounts, clock),
    signIn: new SignIn(
      accounts,
      hasher,
      attempts,
      new SequentialIds('attempt'),
      clock,
      new OpenSession(sessions, new SequentialIds('token'), clock),
      new RecordSecurityEvent(securityLog, clock),
      new NoTransaction(),
    ),
    at: (time: string) => {
      now = new Date(`2027-02-06T${time}Z`);
    },
  };
}

describe('SignIn', () => {
  it('opens a session for the account with this login and this password', async () => {
    const { identify, signIn } = await setup();

    expect(await signIn.execute(RIGHT)).toEqual({
      token: 'token-1',
      expiresAt: new Date('2027-02-06T22:00:00Z'),
    });
    expect(await identify.execute('token-1')).toEqual({
      accountId: 'account-1',
      login: 'agen',
      role: { kind: 'center', centerId: 'center-1' },
    });
  });

  it('accepts the login in capitals, and opens another session each time', async () => {
    const { signIn } = await setup();
    await signIn.execute(RIGHT);

    expect(await signIn.execute({ ...RIGHT, login: ' AGEN ' })).toMatchObject({
      token: 'token-2',
    });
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

describe('the security log', () => {
  it('keeps the successes and the refusals, without what was typed', async () => {
    const { securityLog, signIn } = await setup();
    await signIn.execute(RIGHT);
    await expect(signIn.execute(WRONG)).rejects.toThrow();
    await expect(signIn.execute({ ...WRONG, login: 'tonneins' })).rejects.toThrow();

    const where = { at: new Date('2027-02-06T10:00:00Z'), address: '192.0.2.1' };
    expect(securityLog.all()).toEqual([
      { type: 'signed-in', accountId: 'account-1', ...where },
      { type: 'sign-in-refused', accountId: 'account-1', ...where },
      { type: 'sign-in-refused', ...where },
    ]);
  });

  it('does not grow with the attempts that are stopped before any check', async () => {
    const { securityLog, signIn } = await setup();
    for (let time = 0; time < 30; time += 1) {
      await expect(signIn.execute(WRONG)).rejects.toThrow();
    }

    expect(securityLog.all()).toHaveLength(5);
  });
});

describe('a session', () => {
  it('ends after 12 hours, then leaves the store at the next sign-in', async () => {
    const { at, identify, sessions, signIn } = await setup();
    await signIn.execute(RIGHT);

    at('21:59:59');
    expect(await identify.execute('token-1')).toBeDefined();
    at('22:00:00');
    expect(await identify.execute('token-1')).toBeUndefined();

    expect(await sessions.find('token-1')).toBeDefined();
    await signIn.execute(RIGHT);
    expect(await sessions.find('token-1')).toBeUndefined();
    expect(await sessions.find('token-2')).toBeDefined();
  });

  it('is unknown with any other token', async () => {
    const { identify, signIn } = await setup();
    await signIn.execute(RIGHT);

    expect(await identify.execute('token-2')).toBeUndefined();
    expect(await identify.execute('')).toBeUndefined();
  });
});

describe('a deactivated account', () => {
  it('is out from the very next request', async () => {
    const { deactivate, identify, signIn } = await setup();
    await signIn.execute(RIGHT);

    await deactivate.execute('account-1');

    expect(await identify.execute('token-1')).toBeUndefined();
  });

  it('gets the same refusal as a wrong password, after the same work', async () => {
    const { deactivate, hasher, signIn } = await setup();
    await deactivate.execute('account-1');

    await expect(signIn.execute(RIGHT)).rejects.toMatchObject({ code: 'sign-in-refused' });
    expect(hasher.checks).toBe(1);
  });

  it('must exist', async () => {
    const { deactivate } = await setup();

    await expect(deactivate.execute('account-2')).rejects.toMatchObject({
      code: 'account-not-found',
    });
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

    expect(await context.signIn.execute({ ...RIGHT, address: '192.0.2.2' })).toMatchObject({
      token: 'token-1',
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
    expect(await context.signIn.execute(RIGHT)).toMatchObject({ token: 'token-1' });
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
