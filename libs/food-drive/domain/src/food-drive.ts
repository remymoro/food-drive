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

  /** Days are written YYYY-MM-DD. */
  static create(params: {
    id: string;
    name: string;
    startDay: string;
    endDay: string;
  }): FoodDrive {
    return new FoodDrive(
      params.id,
      FoodDriveName.create(params.name),
      Period.create(CalendarDay.parse(params.startDay), CalendarDay.parse(params.endDay)),
      'preparation',
    );
  }
}
