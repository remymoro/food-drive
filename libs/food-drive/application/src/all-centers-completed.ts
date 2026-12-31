import type { CenterProgressRepository } from './center-progress.repository.js';
import { participatingCenterIds } from './participating-center.js';
import type { StoreParticipationRepository } from './store-participation.repository.js';

export async function allCentersCompleted(
  participations: StoreParticipationRepository,
  progresses: CenterProgressRepository,
  foodDriveId: string,
): Promise<boolean> {
  for (const centerId of await participatingCenterIds(participations, foodDriveId)) {
    if (!(await progresses.find(foodDriveId, centerId))?.isCompleted) {
      return false;
    }
  }
  return true;
}
