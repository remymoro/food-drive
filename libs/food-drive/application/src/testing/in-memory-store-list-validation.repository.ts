import type { StoreListValidation } from '@food-drive/food-drive-domain';
import type { StoreListValidationRepository } from '../ports/store-list-validation.repository.js';

export class InMemoryStoreListValidationRepository implements StoreListValidationRepository {
  #validations: StoreListValidation[] = [];

  async save(validation: StoreListValidation): Promise<void> {
    const { foodDriveId, centerId } = validation;
    const isKnown = this.#validations.some(
      (other) => other.foodDriveId === foodDriveId && other.centerId === centerId,
    );
    if (!isKnown) {
      this.#validations.push(validation);
    }
  }

  async remove(foodDriveId: string, centerId: string): Promise<void> {
    this.#validations = this.#validations.filter(
      (other) => other.foodDriveId !== foodDriveId || other.centerId !== centerId,
    );
  }

  async findByFoodDrive(foodDriveId: string): Promise<StoreListValidation[]> {
    return this.#validations.filter((validation) => validation.foodDriveId === foodDriveId);
  }
}
