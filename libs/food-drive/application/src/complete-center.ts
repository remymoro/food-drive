import { CenterProgress, Reason, Signature } from '@food-drive/food-drive-domain';
import type { Clock } from '@food-drive/shared-application';
import { DomainError } from '@food-drive/shared-domain';
import type { CenterProgressRepository } from './center-progress.repository.js';
import type { Directory } from './directory.js';
import type { FoodDriveRepository } from './food-drive.repository.js';
import { getFoodDrive } from './get-food-drive.js';
import type { WeighingRepository } from './weighing.repository.js';

export interface CompleteCenterCommand {
  foodDriveId: string;
  /** The center of the session. */
  centerId: string;
  /** Required when the center weighed nothing. */
  reason?: string;
  /** Id of the account of the center. */
  completedBy: string;
}

export class CompleteCenter {
  constructor(
    private readonly foodDrives: FoodDriveRepository,
    private readonly progresses: CenterProgressRepository,
    private readonly weighings: WeighingRepository,
    private readonly directory: Directory,
    private readonly clock: Clock,
  ) {}

  async execute(command: CompleteCenterCommand): Promise<void> {
    const { foodDriveId, centerId } = command;
    const foodDrive = await getFoodDrive(this.foodDrives, foodDriveId);
    // A reopened center closes its entries again, even once the food drive is finished.
    foodDrive.assertStarted();
    if (!(await this.directory.centerIds()).includes(centerId)) {
      throw new DomainError('center-not-found', `There is no active center "${centerId}".`);
    }

    const progress =
      (await this.progresses.find(foodDriveId, centerId)) ??
      CenterProgress.open(foodDriveId, centerId);
    progress.complete(
      {
        hasWeighed: (await this.weighings.countForCenter(foodDriveId, centerId)) > 0,
        reason: command.reason === undefined ? undefined : Reason.create(command.reason),
      },
      Signature.create(command.completedBy, this.clock.now()),
    );
    await this.progresses.save(progress);
  }
}
