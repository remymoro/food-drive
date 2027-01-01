import { CenterProgress, Reason, Signature } from '@food-drive/food-drive-domain';
import type { Clock } from '@food-drive/shared-application';
import type { CenterProgressRepository } from '../ports/center-progress.repository.js';
import type { Directory } from '../ports/directory.js';
import type { EventPublisher } from '../ports/event-publisher.js';
import type { FoodDriveRepository } from '../ports/food-drive.repository.js';
import type { FoodDriveTransaction } from '../ports/food-drive-transaction.js';
import { getFoodDrive } from '../get-food-drive.js';
import { assertParticipatingCenter } from '../participation/participating-center.js';
import type { StoreParticipationRepository } from '../ports/store-participation.repository.js';

export interface ReopenCenterCommand {
  foodDriveId: string;
  centerId: string;
  reason: string;
  /** Id of the administrator. */
  reopenedBy: string;
}

export class ReopenCenter {
  constructor(
    private readonly transaction: FoodDriveTransaction,
    private readonly foodDrives: FoodDriveRepository,
    private readonly participations: StoreParticipationRepository,
    private readonly progresses: CenterProgressRepository,
    private readonly directory: Directory,
    private readonly clock: Clock,
    private readonly events: EventPublisher,
  ) {}

  execute(command: ReopenCenterCommand): Promise<void> {
    return this.transaction.run(command.foodDriveId, () => this.reopen(command));
  }

  private async reopen(command: ReopenCenterCommand): Promise<void> {
    const { foodDriveId, centerId } = command;
    const foodDrive = await getFoodDrive(this.foodDrives, foodDriveId);
    foodDrive.assertRunning();
    await assertParticipatingCenter(this.directory, this.participations, foodDriveId, centerId);

    const progress =
      (await this.progresses.find(foodDriveId, centerId)) ??
      CenterProgress.open(foodDriveId, centerId);
    const now = this.clock.now();
    const event = progress.reopen(
      { entriesClosed: foodDrive.hasClosedEntries(now) },
      Reason.create(command.reason),
      Signature.create(command.reopenedBy, now),
    );
    await this.progresses.save(progress);
    await this.events.publish(event);
  }
}
