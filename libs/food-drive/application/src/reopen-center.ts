import { CenterProgress, Reason, Signature } from '@food-drive/food-drive-domain';
import type { Clock } from '@food-drive/shared-application';
import type { CenterProgressRepository } from './center-progress.repository.js';
import type { EventPublisher } from './event-publisher.js';
import type { FoodDriveRepository } from './food-drive.repository.js';
import { getFoodDrive } from './get-food-drive.js';

export interface ReopenCenterCommand {
  foodDriveId: string;
  centerId: string;
  reason: string;
  /** Id of the administrator. */
  reopenedBy: string;
}

export class ReopenCenter {
  constructor(
    private readonly foodDrives: FoodDriveRepository,
    private readonly progresses: CenterProgressRepository,
    private readonly clock: Clock,
    private readonly events: EventPublisher,
  ) {}

  async execute(command: ReopenCenterCommand): Promise<void> {
    const { foodDriveId, centerId } = command;
    const foodDrive = await getFoodDrive(this.foodDrives, foodDriveId);
    foodDrive.assertRunning();

    const progress =
      (await this.progresses.find(foodDriveId, centerId)) ??
      CenterProgress.open(foodDriveId, centerId);
    const event = progress.reopen(
      Reason.create(command.reason),
      Signature.create(command.reopenedBy, this.clock.now()),
    );
    await this.progresses.save(progress);
    await this.events.publish(event);
  }
}
