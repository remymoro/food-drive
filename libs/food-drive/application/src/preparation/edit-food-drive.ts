import type { Clock } from '@food-drive/shared-application';
import { DomainError } from '@food-drive/shared-domain';
import type { FoodDriveRepository } from '../ports/food-drive.repository.js';
import type { FoodDriveTransaction } from '../ports/food-drive-transaction.js';
import { getFoodDrive } from '../get-food-drive.js';

export interface EditFoodDriveCommand {
  foodDriveId: string;
  name: string;
  /** YYYY-MM-DD */
  startDay: string;
  /** YYYY-MM-DD, included */
  endDay: string;
}

export class EditFoodDrive {
  constructor(
    private readonly transaction: FoodDriveTransaction,
    private readonly foodDrives: FoodDriveRepository,
    private readonly clock: Clock,
  ) {}

  execute(command: EditFoodDriveCommand): Promise<void> {
    return this.transaction.run(command.foodDriveId, () => this.edit(command));
  }

  private async edit(command: EditFoodDriveCommand): Promise<void> {
    const foodDrive = await getFoodDrive(this.foodDrives, command.foodDriveId);
    foodDrive.edit(command, this.clock.now());

    const sameYear = await this.foodDrives.findByYear(foodDrive.year);
    if (sameYear && sameYear.id !== foodDrive.id) {
      throw new DomainError(
        'food-drive-year-taken',
        `There is already a food drive in ${foodDrive.year}.`,
      );
    }
    await this.foodDrives.save(foodDrive);
  }
}
