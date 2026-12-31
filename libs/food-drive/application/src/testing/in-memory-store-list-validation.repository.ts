import type { StoreListValidation } from '@food-drive/food-drive-domain';
import type { StoreListValidationRepository } from '../store-list-validation.repository.js';

export class InMemoryStoreListValidationRepository implements StoreListValidationRepository {
  readonly #validations: StoreListValidation[] = [];

  async save(validation: StoreListValidation): Promise<void> {
    this.#validations.push(validation);
  }

  async findByFoodDrive(foodDriveId: string): Promise<StoreListValidation[]> {
    return this.#validations.filter((validation) => validation.foodDriveId === foodDriveId);
  }
}
