import type { FoodDriveRepository } from './food-drive.repository.js';
import { getFoodDrive } from './get-food-drive.js';

export class FinishFoodDrive {
  constructor(private readonly foodDrives: FoodDriveRepository) {}

  async execute(foodDriveId: string): Promise<void> {
    const foodDrive = await getFoodDrive(this.foodDrives, foodDriveId);
    foodDrive.finish();
    await this.foodDrives.save(foodDrive);
  }
}
