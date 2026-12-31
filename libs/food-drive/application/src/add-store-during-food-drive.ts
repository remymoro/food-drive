import { Reason, Signature } from '@food-drive/food-drive-domain';
import type { Clock } from '@food-drive/shared-application';
import type { CenterProgressRepository } from './center-progress.repository.js';
import type { Directory } from './directory.js';
import type { FoodDriveRepository } from './food-drive.repository.js';
import { getFoodDrive } from './get-food-drive.js';
import { participationOf } from './participation-of.js';
import type { StoreParticipationRepository } from './store-participation.repository.js';

export interface AddStoreDuringFoodDriveCommand {
  foodDriveId: string;
  storeId: string;
  reason: string;
  /** Id of the administrator. */
  addedBy: string;
}

export class AddStoreDuringFoodDrive {
  constructor(
    private readonly foodDrives: FoodDriveRepository,
    private readonly participations: StoreParticipationRepository,
    private readonly progresses: CenterProgressRepository,
    private readonly directory: Directory,
    private readonly clock: Clock,
  ) {}

  async execute(command: AddStoreDuringFoodDriveCommand): Promise<void> {
    const foodDrive = await getFoodDrive(this.foodDrives, command.foodDriveId);
    foodDrive.assertRunning();
    const reason = Reason.create(command.reason);

    const participation = await participationOf(
      this.participations,
      this.directory,
      command.foodDriveId,
      command.storeId,
    );
    participation.add(reason, Signature.create(command.addedBy, this.clock.now()));
    // A center that is done could not weigh the new store: it is reopened first.
    const progress = await this.progresses.find(
      command.foodDriveId,
      participation.managingCenterId,
    );
    progress?.assertCanWeigh();
    await this.participations.save(participation);
    if (foodDrive.closureRequested) {
      foodDrive.cancelClosureRequest();
      await this.foodDrives.save(foodDrive);
    }
  }
}
