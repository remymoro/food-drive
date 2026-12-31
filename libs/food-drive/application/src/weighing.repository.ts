import type { Weighing } from '@food-drive/food-drive-domain';

/** Port: where weighings are kept. */
export interface WeighingRepository {
  /**
   * Adds a weighing, or cancels a known one. Refuses with `weighing-conflict` a new
   * weighing whose id or number is already used, and a second cancellation.
   */
  save(weighing: Weighing): Promise<void>;
  findById(id: string): Promise<Weighing | undefined>;
  /** How many weighings a store already has, cancelled ones included: numbers are not reused. */
  countFor(foodDriveId: string, storeId: string): Promise<number>;
  /** How many weighings of a store count: the cancelled ones do not. */
  countActiveForStore(foodDriveId: string, storeId: string): Promise<number>;
  /** How many weighings of a center count: the cancelled ones do not. */
  countActiveForCenter(foodDriveId: string, centerId: string): Promise<number>;
}
