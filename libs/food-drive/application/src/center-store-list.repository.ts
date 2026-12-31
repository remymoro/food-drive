import type { CenterStoreList } from '@food-drive/food-drive-domain';

/** Port: where the answers of the stores are kept, one list per center and food drive. */
export interface CenterStoreListRepository {
  save(list: CenterStoreList): Promise<void>;
  find(foodDriveId: string, centerId: string): Promise<CenterStoreList | undefined>;
  findByFoodDrive(foodDriveId: string): Promise<CenterStoreList[]>;
}
