import { FoodDriveCatalog } from '@food-drive/food-drive-domain';
import type { Clock } from '@food-drive/shared-application';
import type { Directory } from '../ports/directory.js';
import type { EventPublisher } from '../ports/event-publisher.js';
import type { FoodDriveCatalogRepository } from '../ports/food-drive-catalog.repository.js';
import type { FoodDriveRepository } from '../ports/food-drive.repository.js';
import type { FoodDriveTransaction } from '../ports/food-drive-transaction.js';
import { getFoodDrive } from '../get-food-drive.js';
import type { StoreParticipationRepository } from '../ports/store-participation.repository.js';

export class StartFoodDrive {
  constructor(
    private readonly transaction: FoodDriveTransaction,
    private readonly foodDrives: FoodDriveRepository,
    private readonly participations: StoreParticipationRepository,
    private readonly catalogs: FoodDriveCatalogRepository,
    private readonly directory: Directory,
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

    // Read once: the catalog is frozen at the very instant of the start.
    const now = this.clock.now();
    const started = foodDrive.start({ hasParticipatingStore }, now);
    const products = await this.directory.products();
    await this.catalogs.add(FoodDriveCatalog.freeze({ foodDriveId, products }, now));
    await this.foodDrives.save(foodDrive);
    // In the same transaction: nobody is told about a start that did not happen.
    await this.events.publish(started);
  }
}
