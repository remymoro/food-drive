import { DomainError } from '@food-drive/shared-domain';
import type { Directory } from '../ports/directory.js';
import type { StoreListValidationRepository } from '../ports/store-list-validation.repository.js';
import type { StoreParticipationRepository } from '../ports/store-participation.repository.js';

/** The stores that a center takes care of in this food drive, and that have not answered. */
export async function silentStoreIds(
  directory: Directory,
  participations: StoreParticipationRepository,
  foodDriveId: string,
  centerId: string,
): Promise<string[]> {
  const known = await participations.findByFoodDrive(foodDriveId);
  const ids = new Set(known.map(({ storeId }) => storeId));
  const neverSeen = (await directory.stores()).filter(
    (store) => store.centerId === centerId && !ids.has(store.id),
  );
  const silent = known.filter(
    ({ managingCenterId, status }) => managingCenterId === centerId && status === 'unanswered',
  );
  return [...neverSeen.map(({ id }) => id), ...silent.map(({ storeId }) => storeId)];
}

/** Silence is not an answer: each store says yes or no before the list is ready. */
export function assertEveryStoreAnswered(silent: readonly string[]): void {
  if (silent.length > 0) {
    throw new DomainError('store-list-incomplete', `Without an answer: ${silent.join(', ')}.`);
  }
}

/**
 * A validated list belongs to the administrator, with the stores that are created later. It only
 * opens again when another center gives it a silent store.
 */
export async function assertStoreListOpen(
  validations: StoreListValidationRepository,
  foodDriveId: string,
  centerId: string,
): Promise<void> {
  const validated = await validations.findByFoodDrive(foodDriveId);
  if (validated.some((validation) => validation.centerId === centerId)) {
    throw new DomainError('store-list-closed', 'Only the administrator can still change this list.');
  }
}
