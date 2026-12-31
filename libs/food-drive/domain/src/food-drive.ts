import { FoodDriveName } from './food-drive-name.js';

export type FoodDriveStatus = 'preparation';

/** The yearly campaign. Aggregate root of this context. */
export class FoodDrive {
  private constructor(
    readonly id: string,
    readonly name: FoodDriveName,
    readonly status: FoodDriveStatus,
  ) {}

  static create(params: { id: string; name: string }): FoodDrive {
    return new FoodDrive(params.id, FoodDriveName.create(params.name), 'preparation');
  }
}
