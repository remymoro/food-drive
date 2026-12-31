import type { Clock } from '@food-drive/shared-application';
import type { FoodDriveRepository } from './food-drive.repository.js';
import { getFoodDrive } from './get-food-drive.js';
import type { StoreParticipationRepository } from './store-participation.repository.js';

export class StartFoodDrive {
  constructor(
    private readonly foodDrives: FoodDriveRepository,
    private readonly participations: StoreParticipationRepository,
    private readonly clock: Clock,
  ) {}

  async execute(foodDriveId: string): Promise<void> {
    const foodDrive = await getFoodDrive(this.foodDrives, foodDriveId);
    const stores = await this.participations.findByFoodDrive(foodDriveId);
    const participatingStores = stores.filter((store) => store.status === 'participates').length;

    foodDrive.start({ participatingStores }, this.clock.now());
    await this.foodDrives.save(foodDrive);
  }
}
