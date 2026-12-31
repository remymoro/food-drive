import { describe, expect, it } from 'vitest';
import { assertFewEnough, watchedSince } from './index.js';

const none = { sameLoginAndAddress: 0, sameAddress: 0, sameLogin: 0 };

describe('the limits of signing in', () => {
  it.each([
    ['sameLoginAndAddress', 5],
    ['sameAddress', 20],
    ['sameLogin', 50],
  ])('%s: at most %i attempts', (count, most) => {
    expect(() => assertFewEnough({ ...none, [count]: most })).not.toThrow();
    expect(() => assertFewEnough({ ...none, [count]: most + 1 })).toThrow(
      expect.objectContaining({ code: 'too-many-attempts' }),
    );
  });

  it('look at the last 15 minutes', () => {
    expect(watchedSince(new Date('2027-02-06T10:00:00Z'))).toEqual(
      new Date('2027-02-06T09:45:00Z'),
    );
  });
});
