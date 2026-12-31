import { DomainError } from '@food-drive/shared-domain';
import { CalendarDay } from './calendar-day.js';
import { FoodDriveName } from './food-drive-name.js';
import { Period } from './period.js';

export type FoodDriveStatus = 'preparation';

/** The yearly campaign. Aggregate root of this context. */
export class FoodDrive {
  private constructor(
    readonly id: string,
    readonly name: FoodDriveName,
    readonly period: Period,
    readonly status: FoodDriveStatus,
  ) {}

  /**
   * Days are written YYYY-MM-DD.
   * @param now the current instant, given by the clock of the use case
   */
  static create(
    params: { id: string; name: string; startDay: string; endDay: string },
    now: Date,
  ): FoodDrive {
    const name = FoodDriveName.create(params.name);
    const period = Period.create(
      CalendarDay.parse(params.startDay),
      CalendarDay.parse(params.endDay),
    );
    if (CalendarDay.inParis(now).isAfter(period.start)) {
      throw new DomainError('food-drive-start-in-past', 'A food drive cannot start in the past.');
    }
    return new FoodDrive(params.id, name, period, 'preparation');
  }

  /** The year of the campaign: the one of its first day. */
  get year(): number {
    return this.period.start.year;
  }
}
