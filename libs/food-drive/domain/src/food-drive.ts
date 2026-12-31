export type FoodDriveStatus = 'preparation';

/** The yearly campaign. Aggregate root of this context. */
export class FoodDrive {
  private constructor(
    readonly id: string,
    readonly status: FoodDriveStatus,
  ) {}

  static create(params: { id: string }): FoodDrive {
    return new FoodDrive(params.id, 'preparation');
  }
}
