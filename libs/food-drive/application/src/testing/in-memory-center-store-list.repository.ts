import { CenterStoreList, type CenterStoreListSnapshot } from '@food-drive/food-drive-domain';
import type { CenterStoreListRepository } from '../center-store-list.repository.js';

export class InMemoryCenterStoreListRepository implements CenterStoreListRepository {
  #rows: CenterStoreListSnapshot[] = [];

  async save(list: CenterStoreList): Promise<void> {
    const row = list.toSnapshot();
    this.#rows = [...this.#rows.filter((other) => !sameList(other, row)), row];
  }

  async find(foodDriveId: string, centerId: string): Promise<CenterStoreList | undefined> {
    const row = this.#rows.find((other) => sameList(other, { foodDriveId, centerId }));
    return row && CenterStoreList.restore(row);
  }

  async findByStore(foodDriveId: string, storeId: string): Promise<CenterStoreList | undefined> {
    const lists = await this.findByFoodDrive(foodDriveId);
    return lists.find((list) => list.participationOf(storeId) !== 'unanswered');
  }

  async findByFoodDrive(foodDriveId: string): Promise<CenterStoreList[]> {
    return this.#rows
      .filter((row) => row.foodDriveId === foodDriveId)
      .map((row) => CenterStoreList.restore(row));
  }
}

type Key = Pick<CenterStoreListSnapshot, 'foodDriveId' | 'centerId'>;

function sameList(a: Key, b: Key): boolean {
  return a.foodDriveId === b.foodDriveId && a.centerId === b.centerId;
}
