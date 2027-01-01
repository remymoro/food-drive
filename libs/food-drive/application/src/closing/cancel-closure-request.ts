import type { CenterReopened } from '@food-drive/food-drive-domain';
import type { FoodDriveRepository } from '../ports/food-drive.repository.js';
import { getFoodDrive } from '../get-food-drive.js';

/** Listens to the reopening of a center. */
export class CancelClosureRequest {
  constructor(private readonly foodDrives: FoodDriveRepository) {}

  async handle({ foodDriveId }: CenterReopened): Promise<void> {
    const foodDrive = await getFoodDrive(this.foodDrives, foodDriveId);
    if (!foodDrive.closureRequested) {
      return;
    }
    foodDrive.cancelClosureRequest();
    await this.foodDrives.save(foodDrive);
  }
}
