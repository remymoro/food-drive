import { randomUUID } from 'node:crypto';
import type { Clock, IdGenerator } from '@food-drive/shared-application';

/** The clock of the machine. */
export class SystemClock implements Clock {
  now(): Date {
    return new Date();
  }
}

/** Ids that nobody can guess, and that two servers never give twice. */
export class RandomIds implements IdGenerator {
  next(): string {
    return randomUUID();
  }
}
