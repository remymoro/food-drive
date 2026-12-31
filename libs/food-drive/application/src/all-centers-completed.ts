import type { CenterProgressRepository } from './center-progress.repository.js';
import { participatingCenterIds } from './participating-center.js';
import type { StoreParticipationRepository } from './store-participation.repository.js';

/** False when no center takes part: there is nothing to close. */
export async function allCentersCompleted(
  participations: StoreParticipationRepository,
  progresses: CenterProgressRepository,
  foodDriveId: string,
): Promise<boolean> {
  const centerIds = await participatingCenterIds(participations, foodDriveId);
  if (centerIds.length === 0) {
    return false;
  }
  for (const centerId of centerIds) {
    if (!(await progresses.find(foodDriveId, centerId))?.isCompleted) {
      return false;
    }
  }
  return true;
}
