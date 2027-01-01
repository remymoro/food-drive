import { CenterProgress, type CenterProgressSnapshot } from '@food-drive/food-drive-domain';
import type { CenterProgressRepository } from '../ports/center-progress.repository.js';

export class InMemoryCenterProgressRepository implements CenterProgressRepository {
  #rows: CenterProgressSnapshot[] = [];

  async save(progress: CenterProgress): Promise<void> {
    const row = progress.toSnapshot();
    const others = this.#rows.filter(
      (other) => other.foodDriveId !== row.foodDriveId || other.centerId !== row.centerId,
    );
    this.#rows = [...others, row];
  }

  async find(foodDriveId: string, centerId: string): Promise<CenterProgress | undefined> {
    const row = this.#rows.find(
      (other) => other.foodDriveId === foodDriveId && other.centerId === centerId,
    );
    return row && CenterProgress.restore(row);
  }
}
