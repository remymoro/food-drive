import { StoreParticipation } from '@food-drive/food-drive-domain';
import { DomainError } from '@food-drive/shared-domain';
import type { Directory } from '../ports/directory.js';
import type { StoreParticipationRepository } from '../ports/store-participation.repository.js';

/**
 * For the administrator: the participation of a store, opened with its center of
 * the directory if no center has declared it yet. It is not saved here.
 */
export async function participationOf(
  participations: StoreParticipationRepository,
  directory: Directory,
  foodDriveId: string,
  storeId: string,
): Promise<StoreParticipation> {
  const known = await participations.find(foodDriveId, storeId);
  if (known) {
    return known;
  }
  const managingCenterId = await directory.centerOfStore(storeId);
  if (!managingCenterId) {
    throw new DomainError('store-not-found', `There is no store "${storeId}".`);
  }
  return StoreParticipation.open({ foodDriveId, storeId, managingCenterId });
}
