import type { Clock } from '@food-drive/shared-application';
import type { EventPublisher } from '../ports/event-publisher.js';
import type { FoodDriveRepository } from '../ports/food-drive.repository.js';
import type { FoodDriveTransaction } from '../ports/food-drive-transaction.js';
import { getFoodDrive } from '../get-food-drive.js';
import type { StoreParticipationRepository } from '../ports/store-participation.repository.js';

export class StartFoodDrive {
  constructor(
    private readonly transaction: FoodDriveTransaction,
    private readonly foodDrives: FoodDriveRepository,
    private readonly participations: StoreParticipationRepository,
    private readonly clock: Clock,
    private readonly events: EventPublisher,
  ) {}

  execute(foodDriveId: string): Promise<void> {
    return this.transaction.run(foodDriveId, () => this.start(foodDriveId));
  }

  private async start(foodDriveId: string): Promise<void> {
    const foodDrive = await getFoodDrive(this.foodDrives, foodDriveId);
    const stores = await this.participations.findByFoodDrive(foodDriveId);
    const hasParticipatingStore = stores.some((store) => store.status === 'participates');

    const started = foodDrive.start({ hasParticipatingStore }, this.clock.now());
    await this.foodDrives.save(foodDrive);
    // In the same transaction: nobody is told about a start that did not happen.
    await this.events.publish(started);
  }
}
