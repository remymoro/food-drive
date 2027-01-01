import { StoreParticipation, type StoreParticipationSnapshot } from '@food-drive/food-drive-domain';
import type { StoreParticipationRepository } from '../ports/store-participation.repository.js';

export class InMemoryStoreParticipationRepository implements StoreParticipationRepository {
  #rows: StoreParticipationSnapshot[] = [];

  async save(participation: StoreParticipation): Promise<void> {
    const row = participation.toSnapshot();
    const others = this.#rows.filter(
      (other) => other.foodDriveId !== row.foodDriveId || other.storeId !== row.storeId,
    );
    this.#rows = [...others, row];
  }

  async find(foodDriveId: string, storeId: string): Promise<StoreParticipation | undefined> {
    const row = this.#rows.find(
      (other) => other.foodDriveId === foodDriveId && other.storeId === storeId,
    );
    return row && StoreParticipation.restore(row);
  }

  async findByFoodDrive(foodDriveId: string): Promise<StoreParticipation[]> {
    return this.#rows
      .filter((row) => row.foodDriveId === foodDriveId)
      .map((row) => StoreParticipation.restore(row));
  }

  /** For assertions only: what was saved. */
  all(): StoreParticipationSnapshot[] {
    return this.#rows;
  }
}
