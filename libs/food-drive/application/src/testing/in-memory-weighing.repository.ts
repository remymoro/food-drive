import { Weighing, type WeighingSnapshot } from '@food-drive/food-drive-domain';
import type { WeighingRepository } from '../weighing.repository.js';

export class InMemoryWeighingRepository implements WeighingRepository {
  readonly #rows: WeighingSnapshot[] = [];

  async save(weighing: Weighing): Promise<void> {
    const row = weighing.toSnapshot();
    const index = this.#rows.findIndex((other) => other.id === row.id);
    this.#rows.splice(index === -1 ? this.#rows.length : index, 1, row);
  }

  async findById(id: string): Promise<Weighing | undefined> {
    const row = this.#rows.find((other) => other.id === id);
    return row && Weighing.restore(row);
  }

  async countFor(foodDriveId: string, storeId: string): Promise<number> {
    return this.#rows.filter((row) => row.foodDriveId === foodDriveId && row.storeId === storeId)
      .length;
  }

  async countActiveForStore(foodDriveId: string, storeId: string): Promise<number> {
    return this.#rows.filter(
      (row) => row.foodDriveId === foodDriveId && row.storeId === storeId && !row.cancellation,
    ).length;
  }

  async countActiveForCenter(foodDriveId: string, centerId: string): Promise<number> {
    return this.#rows.filter(
      (row) =>
        row.foodDriveId === foodDriveId && row.centerId === centerId && !row.cancellation,
    ).length;
  }

  /** For assertions only: what was saved. */
  all(): WeighingSnapshot[] {
    return this.#rows;
  }
}
