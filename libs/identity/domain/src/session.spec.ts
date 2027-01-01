import { describe, expect, it } from 'vitest';
import { Session } from './index.js';

const session = Session.open('account-1', new Date('2027-02-06T08:00:00Z'));

describe('Session', () => {
  it('lasts 12 hours, however much it is used', () => {
    expect(session.expiresAt).toEqual(new Date('2027-02-06T20:00:00Z'));
    expect(session.isOver(new Date('2027-02-06T19:59:59.999Z'))).toBe(false);
    expect(session.isOver(new Date('2027-02-06T20:00:00Z'))).toBe(true);
  });
});
