import { Signature } from '@food-drive/food-drive-domain';
import type { Clock } from '@food-drive/shared-application';
import { DomainError } from '@food-drive/shared-domain';
import type { Directory } from '../ports/directory.js';
import type { FoodDriveRepository } from '../ports/food-drive.repository.js';
import type { FoodDriveTransaction } from '../ports/food-drive-transaction.js';
import { getFoodDrive } from '../get-food-drive.js';
import { participationOf } from './participation-of.js';
import type { StoreParticipationRepository } from '../ports/store-participation.repository.js';

export interface ReassignStoreCommand {
  foodDriveId: string;
  storeId: string;
  /** The center that takes care of the store for this food drive. */
  toCenterId: string;
  /** Id of the administrator. */
  reassignedBy: string;
}

/** For one food drive only: the store stays attached to its center in the directory. */
export class ReassignStore {
  constructor(
    private readonly transaction: FoodDriveTransaction,
    private readonly foodDrives: FoodDriveRepository,
    private readonly participations: StoreParticipationRepository,
    private readonly directory: Directory,
    private readonly clock: Clock,
  ) {}

  execute(command: ReassignStoreCommand): Promise<void> {
    return this.transaction.run(command.foodDriveId, () => this.reassign(command));
  }

  private async reassign({
    foodDriveId,
    storeId,
    toCenterId,
    reassignedBy,
  }: ReassignStoreCommand): Promise<void> {
    const foodDrive = await getFoodDrive(this.foodDrives, foodDriveId);
    foodDrive.assertInPreparation();

    if (!(await this.directory.centerIds()).includes(toCenterId)) {
      throw new DomainError('center-not-found', `There is no active center "${toCenterId}".`);
    }
    const participation = await participationOf(
      this.participations,
      this.directory,
      foodDriveId,
      storeId,
    );
    // Saving here would freeze the center of a store that nobody exchanged.
    if (participation.managingCenterId === toCenterId) {
      return;
    }
    participation.reassignTo(toCenterId, Signature.create(reassignedBy, this.clock.now()));
    await this.participations.save(participation);
  }
}
