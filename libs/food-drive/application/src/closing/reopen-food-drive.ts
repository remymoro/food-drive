import { Reason, Signature } from '@food-drive/food-drive-domain';
import type { Clock } from '@food-drive/shared-application';
import type { FoodDriveRepository } from '../ports/food-drive.repository.js';
import type { FoodDriveTransaction } from '../ports/food-drive-transaction.js';
import { getFoodDrive } from '../get-food-drive.js';

export interface ReopenFoodDriveCommand {
  foodDriveId: string;
  reason: string;
  /** Id of the administrator. */
  reopenedBy: string;
}

export class ReopenFoodDrive {
  constructor(
    private readonly transaction: FoodDriveTransaction,
    private readonly foodDrives: FoodDriveRepository,
    private readonly clock: Clock,
  ) {}

  execute(command: ReopenFoodDriveCommand): Promise<void> {
    return this.transaction.run(command.foodDriveId, () => this.reopen(command));
  }

  private async reopen({ foodDriveId, reason, reopenedBy }: ReopenFoodDriveCommand): Promise<void> {
    const foodDrive = await getFoodDrive(this.foodDrives, foodDriveId);
    foodDrive.reopen(Reason.create(reason), Signature.create(reopenedBy, this.clock.now()));
    await this.foodDrives.save(foodDrive);
  }
}
