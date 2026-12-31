import { FoodDrive } from '@food-drive/food-drive-domain';
import { DomainError } from '@food-drive/shared-domain';
import type { Clock } from '@food-drive/shared-application';
import type { FoodDriveRepository } from './food-drive.repository.js';
import type { IdGenerator } from './id-generator.js';

export interface CreateFoodDriveCommand {
  name: string;
  /** YYYY-MM-DD */
  startDay: string;
  /** YYYY-MM-DD, included */
  endDay: string;
}

export class CreateFoodDrive {
  constructor(
    private readonly foodDrives: FoodDriveRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  /** @returns the id of the new food drive */
  async execute(command: CreateFoodDriveCommand): Promise<string> {
    const foodDrive = FoodDrive.create({ ...command, id: this.ids.next() }, this.clock.now());
    if (await this.foodDrives.findByYear(foodDrive.year)) {
      throw new DomainError(
        'food-drive-year-taken',
        `There is already a food drive in ${foodDrive.year}.`,
      );
    }
    await this.foodDrives.save(foodDrive);
    return foodDrive.id;
  }
}
