import { Signature } from '@food-drive/food-drive-domain';
import type { Clock } from '@food-drive/shared-application';
import { allCentersCompleted } from './all-centers-completed.js';
import type { CenterProgressRepository } from '../ports/center-progress.repository.js';
import type { FoodDriveRepository } from '../ports/food-drive.repository.js';
import type { FoodDriveTransaction } from '../ports/food-drive-transaction.js';
import { getFoodDrive } from '../get-food-drive.js';
import type { StoreParticipationRepository } from '../ports/store-participation.repository.js';

export interface ApproveClosureCommand {
  foodDriveId: string;
  /** Id of the administrator. */
  approvedBy: string;
}

/** The administrator closes the food drive whose closure was requested. */
export class ApproveClosure {
  constructor(
    private readonly transaction: FoodDriveTransaction,
    private readonly foodDrives: FoodDriveRepository,
    private readonly participations: StoreParticipationRepository,
    private readonly progresses: CenterProgressRepository,
    private readonly clock: Clock,
  ) {}

  execute(command: ApproveClosureCommand): Promise<void> {
    return this.transaction.run(command.foodDriveId, () => this.approve(command));
  }

  private async approve({ foodDriveId, approvedBy }: ApproveClosureCommand): Promise<void> {
    const foodDrive = await getFoodDrive(this.foodDrives, foodDriveId);
    foodDrive.approveClosure(
      {
        allCentersCompleted: await allCentersCompleted(
          this.participations,
          this.progresses,
          foodDriveId,
        ),
      },
      Signature.create(approvedBy, this.clock.now()),
    );
    await this.foodDrives.save(foodDrive);
  }
}
