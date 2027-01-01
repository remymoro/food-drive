import { FoodDrive, type FoodDriveSnapshot } from '@food-drive/food-drive-domain';
import { DomainError } from '@food-drive/shared-domain';
import type { FoodDriveRepository } from '../ports/food-drive.repository.js';

/** Stores plain data and rebuilds the aggregate, as a real database would. */
export class InMemoryFoodDriveRepository implements FoodDriveRepository {
  readonly #rows = new Map<string, FoodDriveSnapshot>();

  async save(foodDrive: FoodDrive): Promise<void> {
    if (this.all().some(({ id, year }) => id !== foodDrive.id && year === foodDrive.year)) {
      throw new DomainError(
        'food-drive-year-taken',
        `There is already a food drive in ${foodDrive.year}.`,
      );
    }
    this.#rows.set(foodDrive.id, foodDrive.toSnapshot());
  }

  async findById(id: string): Promise<FoodDrive | undefined> {
    const row = this.#rows.get(id);
    return row && FoodDrive.restore(row);
  }

  async findByYear(year: number): Promise<FoodDrive | undefined> {
    return this.all().find((foodDrive) => foodDrive.year === year);
  }

  /** For assertions only: what was saved. */
  all(): FoodDrive[] {
    return [...this.#rows.values()].map((row) => FoodDrive.restore(row));
  }
}
