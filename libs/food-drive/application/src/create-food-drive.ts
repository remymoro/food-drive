import { FoodDrive } from '@food-drive/food-drive-domain';
import type { FoodDriveRepository } from './food-drive.repository.js';
import type { IdGenerator } from './id-generator.js';

export interface CreateFoodDriveCommand {
  name: string;
}

export class CreateFoodDrive {
  constructor(
    private readonly foodDrives: FoodDriveRepository,
    private readonly ids: IdGenerator,
  ) {}

  /** @returns the id of the new food drive */
  async execute(command: CreateFoodDriveCommand): Promise<string> {
    const foodDrive = FoodDrive.create({ id: this.ids.next(), name: command.name });
    await this.foodDrives.save(foodDrive);
    return foodDrive.id;
  }
}
