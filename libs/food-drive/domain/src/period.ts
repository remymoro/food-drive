import { DomainError } from '@food-drive/shared-domain';
import type { CalendarDay } from './calendar-day.js';

/** Value object: from the first to the last day, both included. */
export class Period {
  private constructor(
    readonly start: CalendarDay,
    readonly end: CalendarDay,
  ) {}

  static create(start: CalendarDay, end: CalendarDay): Period {
    if (!end.isAfter(start)) {
      throw new DomainError('period-end-not-after-start', 'The last day must be after the first day.');
    }
    return new Period(start, end);
  }
}
