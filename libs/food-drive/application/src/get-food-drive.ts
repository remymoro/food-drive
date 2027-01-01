import type { FoodDrive } from '@food-drive/food-drive-domain';
import { DomainError } from '@food-drive/shared-domain';
import type { FoodDriveRepository } from './ports/food-drive.repository.js';

export async function getFoodDrive(foodDrives: FoodDriveRepository, id: string): Promise<FoodDrive> {
  const foodDrive = await foodDrives.findById(id);
  if (!foodDrive) {
    throw new DomainError('food-drive-not-found', `There is no food drive "${id}".`);
  }
  return foodDrive;
}
