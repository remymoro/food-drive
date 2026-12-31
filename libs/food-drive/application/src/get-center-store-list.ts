import { CenterStoreList } from '@food-drive/food-drive-domain';
import type { CenterStoreListRepository } from './center-store-list.repository.js';

/** The list of a center. It is empty until the center does something. */
export async function getCenterStoreList(
  storeLists: CenterStoreListRepository,
  foodDriveId: string,
  centerId: string,
): Promise<CenterStoreList> {
  const list = await storeLists.find(foodDriveId, centerId);
  return list ?? CenterStoreList.empty(foodDriveId, centerId);
}
