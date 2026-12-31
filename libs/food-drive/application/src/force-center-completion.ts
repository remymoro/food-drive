import { CenterProgress, Signature } from '@food-drive/food-drive-domain';
import type { Clock } from '@food-drive/shared-application';
import type { CenterProgressRepository } from './center-progress.repository.js';
import type { Directory } from './directory.js';
import type { EventPublisher } from './event-publisher.js';
import type { FoodDriveRepository } from './food-drive.repository.js';
import { getFoodDrive } from './get-food-drive.js';
import { assertParticipatingCenter } from './participating-center.js';
import type { StoreParticipationRepository } from './store-participation.repository.js';

export interface ForceCenterCompletionCommand {
  foodDriveId: string;
  centerId: string;
  /** Id of the administrator. */
  forcedBy: string;
}

export class ForceCenterCompletion {
  constructor(
    private readonly foodDrives: FoodDriveRepository,
    private readonly participations: StoreParticipationRepository,
    private readonly progresses: CenterProgressRepository,
    private readonly directory: Directory,
    private readonly clock: Clock,
    private readonly events: EventPublisher,
  ) {}

  async execute(command: ForceCenterCompletionCommand): Promise<void> {
    const { foodDriveId, centerId } = command;
    const foodDrive = await getFoodDrive(this.foodDrives, foodDriveId);
    foodDrive.assertRunning();
    await assertParticipatingCenter(this.directory, this.participations, foodDriveId, centerId);

    const progress =
      (await this.progresses.find(foodDriveId, centerId)) ??
      CenterProgress.open(foodDriveId, centerId);
    const event = progress.forceCompletion(Signature.create(command.forcedBy, this.clock.now()));
    await this.progresses.save(progress);
    await this.events.publish(event);
  }
}
