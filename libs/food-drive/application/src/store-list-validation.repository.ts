import type { StoreListValidation } from '@food-drive/food-drive-domain';

/** Port: one validation at most per center and food drive. */
export interface StoreListValidationRepository {
  /** Keeps the first validation of a center: a second one changes nothing. */
  save(validation: StoreListValidation): Promise<void>;
  findByFoodDrive(foodDriveId: string): Promise<StoreListValidation[]>;
}
