import type { FoodDrive } from '@food-drive/food-drive-domain';
import type { FoodDriveRepository } from '../food-drive.repository.js';

export class InMemoryFoodDriveRepository implements FoodDriveRepository {
  readonly #drives = new Map<string, FoodDrive>();

  async save(foodDrive: FoodDrive): Promise<void> {
    this.#drives.set(foodDrive.id, foodDrive);
  }

  async findByYear(year: number): Promise<FoodDrive | undefined> {
    return this.all().find((foodDrive) => foodDrive.year === year);
  }

  /** For assertions only: what was saved. */
  all(): FoodDrive[] {
    return [...this.#drives.values()];
  }
}
