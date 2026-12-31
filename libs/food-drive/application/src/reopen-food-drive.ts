import { Reason, Signature } from '@food-drive/food-drive-domain';
import type { Clock } from '@food-drive/shared-application';
import type { FoodDriveRepository } from './food-drive.repository.js';
import { getFoodDrive } from './get-food-drive.js';

export interface ReopenFoodDriveCommand {
  foodDriveId: string;
  reason: string;
  /** Id of the administrator. */
  reopenedBy: string;
}

export class ReopenFoodDrive {
  constructor(
    private readonly foodDrives: FoodDriveRepository,
    private readonly clock: Clock,
  ) {}

  async execute({ foodDriveId, reason, reopenedBy }: ReopenFoodDriveCommand): Promise<void> {
    const foodDrive = await getFoodDrive(this.foodDrives, foodDriveId);
    foodDrive.reopen(Reason.create(reason), Signature.create(reopenedBy, this.clock.now()));
    await this.foodDrives.save(foodDrive);
  }
}
