import type { Weighing } from '@food-drive/food-drive-domain';

/** Port: where weighings are kept. */
export interface WeighingRepository {
  save(weighing: Weighing): Promise<void>;
  findById(id: string): Promise<Weighing | undefined>;
  /** How many weighings a store already has, cancelled ones included: numbers are not reused. */
  countFor(foodDriveId: string, storeId: string): Promise<number>;
  /** How many weighings of a store count: the cancelled ones do not. */
  countActiveForStore(foodDriveId: string, storeId: string): Promise<number>;
  /** How many weighings of a center count: the cancelled ones do not. */
  countActiveForCenter(foodDriveId: string, centerId: string): Promise<number>;
}
