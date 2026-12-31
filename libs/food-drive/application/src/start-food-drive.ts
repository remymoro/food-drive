import type { Clock } from '@food-drive/shared-application';
import type { EventPublisher } from './event-publisher.js';
import type { FoodDriveRepository } from './food-drive.repository.js';
import { getFoodDrive } from './get-food-drive.js';
import type { StoreParticipationRepository } from './store-participation.repository.js';

export class StartFoodDrive {
  constructor(
    private readonly foodDrives: FoodDriveRepository,
    private readonly participations: StoreParticipationRepository,
    private readonly clock: Clock,
    private readonly events: EventPublisher,
  ) {}

  async execute(foodDriveId: string): Promise<void> {
    const foodDrive = await getFoodDrive(this.foodDrives, foodDriveId);
    const stores = await this.participations.findByFoodDrive(foodDriveId);
    const hasParticipatingStore = stores.some((store) => store.status === 'participates');

    const started = foodDrive.start({ hasParticipatingStore }, this.clock.now());
    await this.foodDrives.save(foodDrive);
    // After the save: nobody is told about a start that did not happen.
    await this.events.publish(started);
  }
}
