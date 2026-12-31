import { expect, it } from 'vitest';
import { FixedClock } from './index.js';

it('always gives the instant chosen by the test, even if a caller changes the date', () => {
  const clock = new FixedClock('2027-02-05T08:00:00Z');

  clock.now().setFullYear(1999);

  expect(clock.now().toISOString()).toBe('2027-02-05T08:00:00.000Z');
});
