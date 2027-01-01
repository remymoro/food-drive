import { Reason, Signature } from '@food-drive/food-drive-domain';
import type { Clock } from '@food-drive/shared-application';
import type { CenterProgressRepository } from '../ports/center-progress.repository.js';
import type { Directory } from '../ports/directory.js';
import type { EventPublisher } from '../ports/event-publisher.js';
import type { FoodDriveRepository } from '../ports/food-drive.repository.js';
import type { FoodDriveTransaction } from '../ports/food-drive-transaction.js';
import { getFoodDrive } from '../get-food-drive.js';
import { participatingCenterIds } from './participating-center.js';
import { participationOf } from './participation-of.js';
import type { StoreParticipationRepository } from '../ports/store-participation.repository.js';

export interface AddStoreDuringFoodDriveCommand {
  foodDriveId: string;
  storeId: string;
  reason: string;
  /** Id of the administrator. */
  addedBy: string;
}

export class AddStoreDuringFoodDrive {
  constructor(
    private readonly transaction: FoodDriveTransaction,
    private readonly foodDrives: FoodDriveRepository,
    private readonly participations: StoreParticipationRepository,
    private readonly progresses: CenterProgressRepository,
    private readonly directory: Directory,
    private readonly clock: Clock,
    private readonly events: EventPublisher,
  ) {}

  execute(command: AddStoreDuringFoodDriveCommand): Promise<void> {
    return this.transaction.run(command.foodDriveId, () => this.add(command));
  }

  private async add(command: AddStoreDuringFoodDriveCommand): Promise<void> {
    const foodDrive = await getFoodDrive(this.foodDrives, command.foodDriveId);
    foodDrive.assertRunning();
    const reason = Reason.create(command.reason);

    const participation = await participationOf(
      this.participations,
      this.directory,
      command.foodDriveId,
      command.storeId,
    );
    const now = this.clock.now();
    const signature = Signature.create(command.addedBy, now);
    participation.add(reason, signature);

    const centerId = participation.managingCenterId;
    const progress = await this.progresses.find(command.foodDriveId, centerId);
    const centers = await participatingCenterIds(this.participations, command.foodDriveId);
    // A done center without any store left cannot be reopened on its own: the new
    // store brings it back. Otherwise the administrator reopens the center first.
    const reopened =
      progress?.isCompleted && !centers.includes(centerId)
        ? progress.reopen({ entriesClosed: foodDrive.hasClosedEntries(now) }, reason, signature)
        : undefined;
    progress?.assertCanWeigh();

    await this.participations.save(participation);
    if (foodDrive.closureRequested) {
      foodDrive.cancelClosureRequest();
      await this.foodDrives.save(foodDrive);
    }
    if (progress && reopened) {
      await this.progresses.save(progress);
      await this.events.publish(reopened);
    }
  }
}
