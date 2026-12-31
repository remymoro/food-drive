import type { FoodDrive } from '@food-drive/food-drive-domain';

/** Port: where food drives are kept. */
export interface FoodDriveRepository {
  save(foodDrive: FoodDrive): Promise<void>;
  findByYear(year: number): Promise<FoodDrive | undefined>;
}
