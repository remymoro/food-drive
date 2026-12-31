import { CenterProgress, Signature } from '@food-drive/food-drive-domain';
import type { Clock } from '@food-drive/shared-application';
import { assertActiveCenter } from './active-center.js';
import type { CenterProgressRepository } from './center-progress.repository.js';
import type { Directory } from './directory.js';
import type { FoodDriveRepository } from './food-drive.repository.js';
import { getFoodDrive } from './get-food-drive.js';

export interface ForceCenterCompletionCommand {
  foodDriveId: string;
  centerId: string;
  /** Id of the administrator. */
  forcedBy: string;
}

export class ForceCenterCompletion {
  constructor(
    private readonly foodDrives: FoodDriveRepository,
    private readonly progresses: CenterProgressRepository,
    private readonly directory: Directory,
    private readonly clock: Clock,
  ) {}

  async execute(command: ForceCenterCompletionCommand): Promise<void> {
    const { foodDriveId, centerId } = command;
    const foodDrive = await getFoodDrive(this.foodDrives, foodDriveId);
    foodDrive.assertStarted();
    await assertActiveCenter(this.directory, centerId);

    const progress =
      (await this.progresses.find(foodDriveId, centerId)) ??
      CenterProgress.open(foodDriveId, centerId);
    progress.forceCompletion(Signature.create(command.forcedBy, this.clock.now()));
    await this.progresses.save(progress);
  }
}
