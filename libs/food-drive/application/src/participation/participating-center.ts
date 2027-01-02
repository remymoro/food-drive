import { DomainError } from '@food-drive/shared-domain';
import type { StoreParticipationRepository } from '../ports/store-participation.repository.js';

/**
 * A center that takes care of at least one participating store. Once a food drive started, its
 * own stores say it, never the directory: a center that left since still corrects its weighings.
 */
export async function assertParticipatingCenter(
  participations: StoreParticipationRepository,
  foodDriveId: string,
  centerId: string,
): Promise<void> {
  if (!(await participatingCenterIds(participations, foodDriveId)).includes(centerId)) {
    throw new DomainError(
      'center-not-participating',
      `Center "${centerId}" has no participating store in this food drive.`,
    );
  }
}

/** The centers that take care of at least one participating store. */
export async function participatingCenterIds(
  participations: StoreParticipationRepository,
  foodDriveId: string,
): Promise<string[]> {
  const stores = await participations.findByFoodDrive(foodDriveId);
  const participating = stores.filter((store) => store.status === 'participates');
  return [...new Set(participating.map((store) => store.managingCenterId))];
}
