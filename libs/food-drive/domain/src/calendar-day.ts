import { DomainError } from '@food-drive/shared-domain';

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

  isAfter(other: CalendarDay): boolean {
    return this.value > other.value;
  }
}
