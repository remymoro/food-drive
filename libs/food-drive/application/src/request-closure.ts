import type { CenterCompleted } from '@food-drive/food-drive-domain';
import { allCentersCompleted } from './all-centers-completed.js';
import type { CenterProgressRepository } from './center-progress.repository.js';
import type { FoodDriveRepository } from './food-drive.repository.js';
import { getFoodDrive } from './get-food-drive.js';
import type { StoreParticipationRepository } from './store-participation.repository.js';

/** Listens to the end of a center: the last one requests the closure. */
export class RequestClosure {
  constructor(
    private readonly foodDrives: FoodDriveRepository,
    private readonly participations: StoreParticipationRepository,
    private readonly progresses: CenterProgressRepository,
  ) {}

  async handle({ foodDriveId }: CenterCompleted): Promise<void> {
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
