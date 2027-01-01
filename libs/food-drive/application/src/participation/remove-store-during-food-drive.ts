import { Reason, Signature } from '@food-drive/food-drive-domain';
import type { Clock } from '@food-drive/shared-application';
import { DomainError } from '@food-drive/shared-domain';
import type { EventPublisher } from '../ports/event-publisher.js';
import type { FoodDriveRepository } from '../ports/food-drive.repository.js';
import type { FoodDriveTransaction } from '../ports/food-drive-transaction.js';
import { getFoodDrive } from '../get-food-drive.js';
import type { StoreParticipationRepository } from '../ports/store-participation.repository.js';
import type { WeighingRepository } from '../ports/weighing.repository.js';

export interface RemoveStoreDuringFoodDriveCommand {
  foodDriveId: string;
  storeId: string;
  reason: string;
  /** Id of the administrator. */
  removedBy: string;
}

export class RemoveStoreDuringFoodDrive {
  constructor(
    private readonly transaction: FoodDriveTransaction,
    private readonly foodDrives: FoodDriveRepository,
    private readonly participations: StoreParticipationRepository,
    private readonly weighings: WeighingRepository,
    private readonly clock: Clock,
    private readonly events: EventPublisher,
  ) {}

  execute(command: RemoveStoreDuringFoodDriveCommand): Promise<void> {
    return this.transaction.run(command.foodDriveId, () => this.remove(command));
  }

  private async remove(command: RemoveStoreDuringFoodDriveCommand): Promise<void> {
    const { foodDriveId, storeId } = command;
    const foodDrive = await getFoodDrive(this.foodDrives, foodDriveId);
    foodDrive.assertRunning();

    const participation = await this.participations.find(foodDriveId, storeId);
    if (!participation) {
      throw new DomainError(
        'store-not-participating',
        `Store "${storeId}" does not participate in this food drive.`,
      );
    }
    if ((await this.weighings.countActiveForStore(foodDriveId, storeId)) > 0) {
      throw new DomainError(
        'store-with-weighing',
        'A store that has a weighing stays in the food drive.',
      );
    }
    const event = participation.remove(
      Reason.create(command.reason),
      Signature.create(command.removedBy, this.clock.now()),
    );
    await this.assertAnotherStoreParticipates(foodDriveId, storeId);
    await this.participations.save(participation);
    await this.events.publish(event);
  }

  /** A food drive always has at least one participating store. */
  private async assertAnotherStoreParticipates(
    foodDriveId: string,
    storeId: string,
  ): Promise<void> {
    const stores = await this.participations.findByFoodDrive(foodDriveId);
    if (!stores.some((store) => store.storeId !== storeId && store.status === 'participates')) {
      throw new DomainError(
        'food-drive-without-store',
        'The last participating store cannot be removed.',
      );
    }
  }
}
