import {
  CreateAccount,
  OpenSession,
  type PasswordHasher,
  RecordSecurityEvent,
  SignIn,
  type SignInAttempt,
  type SignInAttemptRepository,
} from '@food-drive/identity-application';
import {
  InMemoryCenters,
  InMemorySecurityLog,
  InMemorySessionRepository,
  InMemorySignInAttemptRepository,
  NoTransaction,
  ReversibleHasher,
} from '@food-drive/identity-application/testing';
import { watchedSince } from '@food-drive/identity-domain';
import { FixedClock, SequentialIds } from '@food-drive/shared-application/testing';
import { type Database, openDatabase } from '@food-drive/shared-infrastructure';
import { createTestDatabase, type TestDatabase } from '@food-drive/shared-infrastructure/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaAccountRepository, PrismaSignInAttemptRepository } from './index.js';

let test: TestDatabase;
let otherDatabase: Database;
beforeAll(async () => {
  test = await createTestDatabase();
  otherDatabase = openDatabase(test.url);
});
beforeEach(() => test.query('TRUNCATE identity.sign_in_attempt, identity.account CASCADE'));
afterAll(async () => {
  await otherDatabase.$disconnect();
  await test.drop();
});

const at = (time: string) => new Date(`2027-02-06T${time}Z`);
const attempt: SignInAttempt = {
  id: '1',
  login: 'agen',
  address: '192.0.2.1',
  at: at('10:00:00'),
};
const tooMany = { code: 'too-many-attempts' };
const reserve = (attempts: SignInAttemptRepository, row: SignInAttempt) =>
  attempts.reserve(row, watchedSince(row.at));

describe.each([
  ['in memory', () => new InMemorySignInAttemptRepository()],
  ['in PostgreSQL', () => new PrismaSignInAttemptRepository(test.database)],
])('the attempts to sign in %s', (_, open) => {
  let attempts: SignInAttemptRepository;
  beforeEach(() => {
    attempts = open();
  });

  it('counts attempts in progress and failed attempts together', async () => {
    for (let n = 1; n <= 5; n += 1) {
      await reserve(attempts, { ...attempt, id: String(n) });
      if (n <= 3) await attempts.markFailed(String(n));
    }

    await expect(reserve(attempts, { ...attempt, id: '6' })).rejects.toMatchObject(tooMany);
    // Another address still has its own allowance.
    await reserve(attempts, { ...attempt, id: '7', address: '192.0.2.2' });
  });

  it('counts distinct logins from the same address', async () => {
    for (let n = 1; n <= 20; n += 1) {
      await reserve(attempts, { ...attempt, id: String(n), login: `center-${n}` });
    }

    await expect(reserve(attempts, { ...attempt, id: '21' })).rejects.toMatchObject(tooMany);
    await reserve(attempts, { ...attempt, id: '22', address: '192.0.2.2' });
  });

  it('counts the same login from distinct addresses', async () => {
    for (let n = 1; n <= 50; n += 1) {
      await reserve(attempts, { ...attempt, id: String(n), address: `192.0.2.${n}` });
    }

    await expect(
      reserve(attempts, { ...attempt, id: '51', address: '192.0.2.51' }),
    ).rejects.toMatchObject(tooMany);
    await reserve(attempts, { ...attempt, id: '52', login: 'tonneins' });
  });

  it('forgets only this success and completed failures of the same login and address', async () => {
    const pending = { ...attempt, id: '2' };
    const success = { ...attempt, id: '3' };
    await reserve(attempts, attempt);
    await attempts.markFailed(attempt.id);
    await reserve(attempts, pending);
    await reserve(attempts, success);

    await attempts.clearAfterSuccess(success);
    // This attempt was still in progress when the successful sign-in ended.
    await attempts.markFailed(pending.id);
    for (let n = 4; n <= 7; n += 1) {
      await reserve(attempts, { ...attempt, id: String(n) });
    }

    await expect(reserve(attempts, { ...attempt, id: '8' })).rejects.toMatchObject(tooMany);
  });

  it('does not clear failures for the same login elsewhere or other logins here', async () => {
    const elsewhere = { ...attempt, address: '192.0.2.2' };
    const otherLogin = { ...attempt, login: 'tonneins' };
    for (let n = 1; n <= 5; n += 1) {
      await reserve(attempts, { ...elsewhere, id: `elsewhere-${n}` });
      await attempts.markFailed(`elsewhere-${n}`);
      await reserve(attempts, { ...otherLogin, id: `other-${n}` });
      await attempts.markFailed(`other-${n}`);
    }

    await reserve(attempts, attempt);
    await attempts.clearAfterSuccess(attempt);

    await expect(reserve(attempts, { ...elsewhere, id: 'more-elsewhere' }))
      .rejects.toMatchObject(tooMany);
    await expect(reserve(attempts, { ...otherLogin, id: 'more-other' }))
      .rejects.toMatchObject(tooMany);
  });

  it('forgets expired attempts, without extending the wait on refusal', async () => {
    for (let n = 1; n <= 5; n += 1) {
      await reserve(attempts, { ...attempt, id: String(n) });
    }

    await expect(
      reserve(attempts, { ...attempt, id: '6', at: at('10:15:00') }),
    ).rejects.toMatchObject(tooMany);
    await reserve(attempts, { ...attempt, id: '7', at: at('10:15:01') });
  });
});

it('still purges expired attempts when the new reservation is refused', async () => {
  const attempts = new PrismaSignInAttemptRepository(test.database);
  await reserve(attempts, { ...attempt, id: 'expired', login: 'tonneins' });
  for (let n = 1; n <= 5; n += 1) {
    await reserve(attempts, { ...attempt, id: String(n), at: at('10:10:00') });
  }

  await expect(
    reserve(attempts, { ...attempt, id: '6', at: at('10:16:00') }),
  ).rejects.toMatchObject(tooMany);
  expect(await test.query("SELECT id FROM identity.sign_in_attempt WHERE id = 'expired'"))
    .toEqual([]);
});

it('never keeps what was typed as a login in clear', async () => {
  await reserve(new PrismaSignInAttemptRepository(test.database), attempt);

  const rows = await test.query('SELECT * FROM identity.sign_in_attempt');
  expect(JSON.stringify(rows)).not.toContain('agen');
});

describe('two API servers on the same database', () => {
  const repository = (n: number) =>
    new PrismaSignInAttemptRepository(n % 2 === 0 ? test.database : otherDatabase);

  it.each([
    {
      limit: 5,
      name: 'one login at one address',
      keys: (_: number) => ({ login: attempt.login, address: attempt.address }),
    },
    {
      limit: 20,
      name: 'one address and many logins',
      keys: (n: number) => ({ login: `center-${n}`, address: attempt.address }),
    },
    {
      limit: 50,
      name: 'one login from many addresses',
      keys: (n: number) => ({ login: attempt.login, address: `192.0.2.${n + 1}` }),
    },
  ])('reserves exactly $limit attempts for $name', async ({ limit, keys }) => {
    const sent = limit + 5;
    const outcomes = await Promise.allSettled(
      Array.from({ length: sent }, (_, n) =>
        reserve(repository(n), { ...attempt, ...keys(n), id: `attempt-${n}` }),
      ),
    );

    expect(outcomes.filter(({ status }) => status === 'fulfilled')).toHaveLength(limit);
    const refused = outcomes.filter((outcome) => outcome.status === 'rejected');
    expect(refused).toHaveLength(sent - limit);
    for (const outcome of refused) expect(outcome.reason).toMatchObject(tooMany);
    expect(await test.query('SELECT id FROM identity.sign_in_attempt')).toHaveLength(limit);
  }, 20_000);

  it('does not clear an overlapping password check on the other server', async () => {
    const right = { login: 'agen', password: 'correct horse', address: '192.0.2.1' };
    const wrong = { ...right, password: 'battery staple' };
    const hasher = new ReversibleHasher();
    const accounts = new PrismaAccountRepository(test.database);
    await new CreateAccount(
      accounts,
      hasher,
      new SequentialIds('account'),
      new InMemoryCenters(['center-1']),
    ).execute({
      ...right,
      role: { kind: 'center', centerId: 'center-1' },
    });
    const clock = new FixedClock('2027-02-06T10:00:00Z');
    const openSession = new OpenSession(
      new InMemorySessionRepository(),
      new SequentialIds('token'),
      clock,
    );
    const record = new RecordSecurityEvent(new InMemorySecurityLog(), clock);
    const here = new SignIn(
      accounts,
      hasher,
      repository(0),
      new SequentialIds('here'),
      clock,
      openSession,
      record,
      new NoTransaction(),
    );

    let started = () => {};
    const checking = new Promise<void>((resolve) => (started = resolve));
    let release = () => {};
    const released = new Promise<void>((resolve) => (release = resolve));
    const slowHasher: PasswordHasher = {
      hash: (password) => hasher.hash(password),
      verify: async (password, hash) => {
        started();
        await released;
        return hasher.verify(password, hash);
      },
    };
    const there = new SignIn(
      new PrismaAccountRepository(otherDatabase),
      slowHasher,
      repository(1),
      new SequentialIds('there'),
      clock,
      openSession,
      record,
      new NoTransaction(),
    );

    await expect(here.execute(wrong)).rejects.toMatchObject({ code: 'sign-in-refused' });
    const stillChecking = expect(there.execute(wrong)).rejects.toMatchObject({
      code: 'sign-in-refused',
    });
    try {
      await checking;
      expect(await here.execute(right)).toMatchObject({ token: 'token-1' });
      // The completed failure was cleared, but the pending wrong password still counts.
      for (let n = 0; n < 4; n += 1) {
        await expect(here.execute(wrong)).rejects.toMatchObject({ code: 'sign-in-refused' });
      }
      await expect(here.execute(wrong)).rejects.toMatchObject(tooMany);
    } finally {
      release();
      await stillChecking;
    }
    await expect(here.execute(wrong)).rejects.toMatchObject(tooMany);
  });
});
