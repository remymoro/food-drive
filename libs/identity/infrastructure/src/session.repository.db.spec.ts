import type { SessionRepository } from '@food-drive/identity-application';
import { InMemorySessionRepository } from '@food-drive/identity-application/testing';
import { Session } from '@food-drive/identity-domain';
import { createTestDatabase, type TestDatabase } from '@food-drive/shared-infrastructure/testing';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { PrismaSessionRepository, RandomTokens } from './index.js';

let test: TestDatabase;
beforeAll(async () => {
  test = await createTestDatabase();
  await test.query(`INSERT INTO identity.account (id, login, password_hash, role)
    VALUES ('account-1', 'agen', 'hash', 'administrator')`);
});
beforeEach(() => test.query('TRUNCATE identity.session'));
afterAll(() => test.drop());

const session = Session.open('account-1', new Date('2027-02-06T08:00:00.123Z'));
const later = Session.open('account-1', new Date('2027-02-06T09:00:00Z'));

describe.each([
  ['in memory', () => new InMemorySessionRepository()],
  ['in PostgreSQL', () => new PrismaSessionRepository(test.database)],
])('the sessions %s', (_, open) => {
  let sessions: SessionRepository;
  beforeEach(async () => {
    sessions = open();
    await sessions.add('one', session);
    await sessions.add('two', later);
  });

  it('are found again by their token only', async () => {
    expect(await sessions.find('one')).toEqual(session);
    expect(await sessions.find('three')).toBeUndefined();
  });

  it('are removed one by one, and an unknown one is no error', async () => {
    await sessions.remove('one');
    await sessions.remove('three');

    expect(await sessions.find('one')).toBeUndefined();
    expect(await sessions.find('two')).toEqual(later);
  });

  it('are removed once they are over', async () => {
    await sessions.removeOver(session.expiresAt);

    expect(await sessions.find('one')).toBeUndefined();
    expect(await sessions.find('two')).toEqual(later);
  });
});

it('never keeps a token that could be used', async () => {
  await new PrismaSessionRepository(test.database).add('secret-token', session);

  const rows = await test.query('SELECT * FROM identity.session');
  expect(rows).toHaveLength(1);
  expect(JSON.stringify(rows)).not.toContain('secret-token');
});

it('gives tokens of 256 bits, always different', () => {
  const tokens = Array.from({ length: 100 }, () => new RandomTokens().next());

  expect(new Set(tokens).size).toBe(100);
  expect(tokens.every((token) => /^[\w-]{43}$/.test(token))).toBe(true);
});
