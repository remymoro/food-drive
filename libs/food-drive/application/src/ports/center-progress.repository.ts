import type { CenterProgress } from '@food-drive/food-drive-domain';

/** Port: one progress per center and food drive, once something happened to it. */
export interface CenterProgressRepository {
  save(progress: CenterProgress): Promise<void>;
  find(foodDriveId: string, centerId: string): Promise<CenterProgress | undefined>;
}
