import { DomainError } from '@food-drive/shared-domain';

// The Swedish format is exactly YYYY-MM-DD.
const PARIS_DAY = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' });

/** Value object: a day on the calendar, without a time or a time zone. */
export class CalendarDay {
  private constructor(
    /** Always YYYY-MM-DD, so alphabetical order is also date order. */
    readonly value: string,
  ) {}

  static parse(input: string): CalendarDay {
    const date = new Date(`${input}T00:00:00Z`);
    // Comparing the round trip also refuses days such as 30 February.
    const exists =
      /^\d{4}-\d{2}-\d{2}$/.test(input) &&
      !Number.isNaN(date.getTime()) &&
      date.toISOString().startsWith(input);
    if (!exists) {
      throw new DomainError('calendar-day-invalid', `"${input}" is not a day written YYYY-MM-DD.`);
    }
    return new CalendarDay(input);
  }

  /** The day it is in Paris at this instant. The time comes from the caller. */
  static inParis(instant: Date): CalendarDay {
    return CalendarDay.parse(PARIS_DAY.format(instant));
  }

  get year(): number {
    return Number(this.value.slice(0, 4));
  }

  isAfter(other: CalendarDay): boolean {
    return this.value > other.value;
  }
}
