import type { CenterStoreListRepository } from './center-store-list.repository.js';
import type { Directory } from './directory.js';
import type { FoodDriveRepository } from './food-drive.repository.js';
import { getFoodDrive } from './get-food-drive.js';

/** For the administrator: the centers that have not validated their list yet. */
export class ListPendingCenters {
  constructor(
    private readonly foodDrives: FoodDriveRepository,
    private readonly storeLists: CenterStoreListRepository,
    private readonly directory: Directory,
  ) {}

  async execute(foodDriveId: string): Promise<string[]> {
    await getFoodDrive(this.foodDrives, foodDriveId);
    const lists = await this.storeLists.findByFoodDrive(foodDriveId);
    const validated = new Set(lists.filter((list) => list.isValidated).map((list) => list.centerId));
    return (await this.directory.centerIds()).filter((centerId) => !validated.has(centerId));
  }
}
