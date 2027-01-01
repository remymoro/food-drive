import type { StoreParticipation } from '@food-drive/food-drive-domain';

/** Port: one participation per store and food drive. */
export interface StoreParticipationRepository {
  save(participation: StoreParticipation): Promise<void>;
  find(foodDriveId: string, storeId: string): Promise<StoreParticipation | undefined>;
  findByFoodDrive(foodDriveId: string): Promise<StoreParticipation[]>;
}
