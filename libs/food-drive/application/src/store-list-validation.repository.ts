import type { StoreListValidation } from '@food-drive/food-drive-domain';

/** Port: one validation at most per center and food drive. */
export interface StoreListValidationRepository {
  save(validation: StoreListValidation): Promise<void>;
  findByFoodDrive(foodDriveId: string): Promise<StoreListValidation[]>;
}
