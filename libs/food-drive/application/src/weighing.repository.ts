import type { Weighing } from '@food-drive/food-drive-domain';

/** Port: where weighings are kept. */
export interface WeighingRepository {
  save(weighing: Weighing): Promise<void>;
  findById(id: string): Promise<Weighing | undefined>;
  /** How many weighings a store already has in a food drive. */
  countFor(foodDriveId: string, storeId: string): Promise<number>;
  countForCenter(foodDriveId: string, centerId: string): Promise<number>;
}
