import { Reason, Signature } from '@food-drive/food-drive-domain';
import type { Clock } from '@food-drive/shared-application';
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
    await this.participations.save(participation);
  }
}
