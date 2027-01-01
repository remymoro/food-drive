import type { CenterCompleted, StoreRemoved } from '@food-drive/food-drive-domain';
import { allCentersCompleted } from './all-centers-completed.js';
import type { CenterProgressRepository } from '../ports/center-progress.repository.js';
import type { FoodDriveRepository } from '../ports/food-drive.repository.js';
import { getFoodDrive } from '../get-food-drive.js';
import type { StoreParticipationRepository } from '../ports/store-participation.repository.js';

/**
 * Listens to the end of a center and to the removal of a store: once no center
 * is late any more, the closure is requested.
 */
export class RequestClosure {
  constructor(
    private readonly foodDrives: FoodDriveRepository,
    private readonly participations: StoreParticipationRepository,
    private readonly progresses: CenterProgressRepository,
  ) {}

  async handle({ foodDriveId }: CenterCompleted | StoreRemoved): Promise<void> {
    if (!(await allCentersCompleted(this.participations, this.progresses, foodDriveId))) {
      return;
    }
    const foodDrive = await getFoodDrive(this.foodDrives, foodDriveId);
    if (foodDrive.closureRequested) {
      return;
    }
    foodDrive.requestClosure();
    await this.foodDrives.save(foodDrive);
  }
}
