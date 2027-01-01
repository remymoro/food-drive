import type { Directory } from '../ports/directory.js';
import type { FoodDriveRepository } from '../ports/food-drive.repository.js';
import { getFoodDrive } from '../get-food-drive.js';
import type { StoreListValidationRepository } from '../ports/store-list-validation.repository.js';

/** For the administrator: the centers that have not validated their list yet. */
export class ListPendingCenters {
  constructor(
    private readonly foodDrives: FoodDriveRepository,
    private readonly validations: StoreListValidationRepository,
    private readonly directory: Directory,
  ) {}

  async execute(foodDriveId: string): Promise<string[]> {
    await getFoodDrive(this.foodDrives, foodDriveId);
    const validations = await this.validations.findByFoodDrive(foodDriveId);
    const validated = new Set(validations.map((validation) => validation.centerId));
    return (await this.directory.centerIds()).filter((centerId) => !validated.has(centerId));
  }
}
