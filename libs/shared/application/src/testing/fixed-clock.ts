import type { Clock } from '../clock.js';

/** A clock stopped at the instant chosen by the test. */
export class FixedClock implements Clock {
  readonly #instant: number;

  /** @param instant ISO 8601 with its offset, for example 2027-02-05T08:00:00Z */
  constructor(instant: string) {
    this.#instant = Date.parse(instant);
  }

  now(): Date {
    return new Date(this.#instant);
  }
}
