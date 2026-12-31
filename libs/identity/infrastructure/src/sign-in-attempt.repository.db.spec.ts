import type { SignInAttempt, SignInAttemptRepository } from '@food-drive/identity-application';
import { InMemorySignInAttemptRepository } from '@food-drive/identity-application/testing';
import { createTestDatabase, type TestDatabase } from '@food-drive/shared-infrastructure/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaSignInAttemptRepository } from './index.js';

let test: TestDatabase;
beforeAll(async () => {
  test = await createTestDatabase();
});
beforeEach(() => test.query('TRUNCATE identity.sign_in_attempt'));
afterAll(() => test.drop());

const at = (minute: string) => new Date(`2027-02-06T10:${minute}:00Z`);
const attempt: SignInAttempt = { id: '1', login: 'agen', address: '192.0.2.1', at: at('00') };

describe.each([
  ['in memory', () => new InMemorySignInAttemptRepository()],
  ['in PostgreSQL', () => new PrismaSignInAttemptRepository(test.database)],
])('the attempts to sign in %s', (_, open) => {
  let attempts: SignInAttemptRepository;
  beforeEach(async () => {
    attempts = open();
    await attempts.add(attempt);
    await attempts.add({ ...attempt, id: '2', at: at('05') });
    await attempts.add({ ...attempt, id: '3', login: 'tonneins', at: at('05') });
    await attempts.add({ ...attempt, id: '4', address: '192.0.2.2', at: at('05') });
  });
  const count = (since: string) => attempts.countLike(attempt, at(since));

  it('are counted by login, by address, and by both', async () => {
    expect(await count('00')).toEqual({ sameLoginAndAddress: 2, sameAddress: 3, sameLogin: 3 });
    expect(await count('01')).toEqual({ sameLoginAndAddress: 1, sameAddress: 2, sameLogin: 2 });
  });

  it('are removed one by one', async () => {
    await attempts.remove('2');

    expect(await count('00')).toEqual({ sameLoginAndAddress: 1, sameAddress: 2, sameLogin: 2 });
  });

  it('are removed for one login at one address', async () => {
    await attempts.removeLike(attempt);

    expect(await count('00')).toEqual({ sameLoginAndAddress: 0, sameAddress: 1, sameLogin: 1 });
  });

  it('are removed when they are too old', async () => {
    await attempts.removeBefore(at('05'));

    expect(await count('00')).toEqual({ sameLoginAndAddress: 1, sameAddress: 2, sameLogin: 2 });
  });
});

it('never keeps what was typed as a login in clear', async () => {
  await new PrismaSignInAttemptRepository(test.database).add(attempt);

  const rows = await test.query('SELECT * FROM identity.sign_in_attempt');
  expect(JSON.stringify(rows)).not.toContain('agen');
});
