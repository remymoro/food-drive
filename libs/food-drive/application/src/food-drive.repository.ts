import type { FoodDrive } from '@food-drive/food-drive-domain';

/** Port: where food drives are kept. */
export interface FoodDriveRepository {
  /** Refuses with `food-drive-year-taken` when another food drive has the same year. */
  save(foodDrive: FoodDrive): Promise<void>;
  findById(id: string): Promise<FoodDrive | undefined>;
  findByYear(year: number): Promise<FoodDrive | undefined>;
}
