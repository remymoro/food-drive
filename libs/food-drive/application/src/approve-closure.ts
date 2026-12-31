import { allCentersCompleted } from './all-centers-completed.js';
import type { CenterProgressRepository } from './center-progress.repository.js';
import type { FoodDriveRepository } from './food-drive.repository.js';
import { getFoodDrive } from './get-food-drive.js';
import type { StoreParticipationRepository } from './store-participation.repository.js';

/** The administrator closes the food drive whose closure was requested. */
export class ApproveClosure {
  constructor(
    private readonly foodDrives: FoodDriveRepository,
    private readonly participations: StoreParticipationRepository,
    private readonly progresses: CenterProgressRepository,
  ) {}

  async execute(foodDriveId: string): Promise<void> {
    const foodDrive = await getFoodDrive(this.foodDrives, foodDriveId);
    foodDrive.approveClosure({
      allCentersCompleted: await allCentersCompleted(
        this.participations,
        this.progresses,
        foodDriveId,
      ),
    });
    await this.foodDrives.save(foodDrive);
  }
}
