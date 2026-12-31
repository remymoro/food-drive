import { DomainError } from '@food-drive/shared-domain';
import type { Directory } from './directory.js';
import type { StoreParticipationRepository } from './store-participation.repository.js';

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
  const stores = await participations.findByFoodDrive(foodDriveId);
  const takesPart = stores.some(
    (store) => store.managingCenterId === centerId && store.status === 'participates',
  );
  if (!takesPart) {
    throw new DomainError(
      'center-not-participating',
      `Center "${centerId}" has no participating store in this food drive.`,
    );
  }
}
