import { Weighing, type WeighingSnapshot } from '@food-drive/food-drive-domain';
import { DomainError } from '@food-drive/shared-domain';
import type { WeighingRepository } from '../weighing.repository.js';

export class InMemoryWeighingRepository implements WeighingRepository {
  readonly #rows: WeighingSnapshot[] = [];

  async save(weighing: Weighing): Promise<void> {
    const row = weighing.toSnapshot();
    const known = this.#rows.findIndex((other) => other.id === row.id);
    if (known !== -1 && row.cancellation && !this.#rows[known]?.cancellation) {
      this.#rows[known] = row;
      return;
    }
    const hasSameNumber = this.#rows.some(
      (other) =>
        other.foodDriveId === row.foodDriveId &&
        other.storeId === row.storeId &&
        other.number === row.number,
    );
    if (known !== -1 || hasSameNumber) {
      throw new DomainError(
        'weighing-conflict',
        'Another weighing was recorded at the same time. Send this one again.',
      );
    }
    this.#rows.push(row);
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
