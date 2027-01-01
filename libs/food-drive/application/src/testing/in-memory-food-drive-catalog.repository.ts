import { FoodDriveCatalog, type FoodDriveCatalogSnapshot } from '@food-drive/food-drive-domain';
import { DomainError } from '@food-drive/shared-domain';
import type { FoodDriveCatalogRepository } from '../ports/food-drive-catalog.repository.js';

export class InMemoryFoodDriveCatalogRepository implements FoodDriveCatalogRepository {
  readonly #rows = new Map<string, FoodDriveCatalogSnapshot>();

  async add(catalog: FoodDriveCatalog): Promise<void> {
    if (this.#rows.has(catalog.foodDriveId)) {
      throw new DomainError('catalog-already-frozen', 'This food drive already has its products.');
    }
    this.#rows.set(catalog.foodDriveId, catalog.toSnapshot());
  }

  async find(foodDriveId: string): Promise<FoodDriveCatalog | undefined> {
    const row = this.#rows.get(foodDriveId);
    return row && FoodDriveCatalog.restore(row);
  }
}
