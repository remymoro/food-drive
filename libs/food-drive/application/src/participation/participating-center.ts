import { DomainError } from '@food-drive/shared-domain';
import type { Directory } from '../ports/directory.js';
import type { StoreParticipationRepository } from '../ports/store-participation.repository.js';

/** An active center that takes care of at least one participating store. */
export async function assertParticipatingCenter(
  directory: Directory,
  participations: StoreParticipationRepository,
  foodDriveId: string,
  centerId: string,
): Promise<void> {
  if (!(await directory.centerIds()).includes(centerId)) {
    throw new DomainError('center-not-found', `There is no active center "${centerId}".`);
  }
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
