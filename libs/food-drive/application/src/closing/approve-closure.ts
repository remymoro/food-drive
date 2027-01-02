import { Signature, StoreParticipation } from '@food-drive/food-drive-domain';
import type { Clock } from '@food-drive/shared-application';
import { allCentersCompleted } from './all-centers-completed.js';
import type { CenterProgressRepository } from '../ports/center-progress.repository.js';
import type { Directory } from '../ports/directory.js';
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
    private readonly directory: Directory,
    private readonly clock: Clock,
  ) {}

  execute(command: ApproveClosureCommand): Promise<void> {
    return this.transaction.run(command.foodDriveId, () => this.approve(command));
  }

  private async approve({ foodDriveId, approvedBy }: ApproveClosureCommand): Promise<void> {
    const foodDrive = await getFoodDrive(this.foodDrives, foodDriveId);
    const isFirstClosure = foodDrive.status === 'running';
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
    if (isFirstClosure) {
      await this.keepSilentStores(foodDriveId);
    }
    await this.foodDrives.save(foodDrive);
  }

  /**
   * Until now a silent store was only known by the directory. It is written down with its
   * center, once: a store that is created later never enters a food drive of the past, not even
   * when it is corrected and closed again.
   */
  private async keepSilentStores(foodDriveId: string): Promise<void> {
    const known = await this.participations.findByFoodDrive(foodDriveId);
    const ids = new Set(known.map(({ storeId }) => storeId));
    for (const { id, centerId } of await this.directory.stores()) {
      if (!ids.has(id)) {
        await this.participations.save(
          StoreParticipation.open({ foodDriveId, storeId: id, managingCenterId: centerId }),
        );
      }
    }
  }
}
