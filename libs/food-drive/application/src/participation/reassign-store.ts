import { Signature } from '@food-drive/food-drive-domain';
import type { Clock } from '@food-drive/shared-application';
import { DomainError } from '@food-drive/shared-domain';
import type { Directory } from '../ports/directory.js';
import type { FoodDriveRepository } from '../ports/food-drive.repository.js';
import type { FoodDriveTransaction } from '../ports/food-drive-transaction.js';
import { getFoodDrive } from '../get-food-drive.js';
import { participationOf } from './participation-of.js';
import type { NotificationRepository } from '../ports/notification.repository.js';
import type { StoreListValidationRepository } from '../ports/store-list-validation.repository.js';
import type { StoreParticipationRepository } from '../ports/store-participation.repository.js';

export interface ReassignStoreCommand {
  foodDriveId: string;
  storeId: string;
  /** The center that takes care of the store for this food drive. */
  toCenterId: string;
  /** Id of the administrator. */
  reassignedBy: string;
}

/**
 * For one food drive only: the store stays attached to its center in the directory. An answer
 * that was in a validated list stays closed, and a silent store opens the list that receives it.
 * Both centers are told.
 */
export class ReassignStore {
  constructor(
    private readonly transaction: FoodDriveTransaction,
    private readonly foodDrives: FoodDriveRepository,
    private readonly participations: StoreParticipationRepository,
    private readonly validations: StoreListValidationRepository,
    private readonly notifications: NotificationRepository,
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
    const fromCenterId = participation.managingCenterId;
    if (fromCenterId === toCenterId) {
      return;
    }
    const validated = (await this.validations.findByFoodDrive(foodDriveId)).map(
      ({ centerId }) => centerId,
    );
    if (validated.includes(fromCenterId)) {
      participation.closeAnswer();
    }
    if (validated.includes(toCenterId) && participation.status === 'unanswered') {
      await this.openAgain(foodDriveId, toCenterId);
    }
    const signature = Signature.create(reassignedBy, this.clock.now());
    participation.reassignTo(toCenterId, signature);
    await this.participations.save(participation);
    const about = { foodDriveId, storeId, at: signature.at };
    await this.notifications.addAgain({ ...about, type: 'store-received', centerId: toCenterId });
    await this.notifications.addAgain({
      ...about,
      type: 'store-handed-over',
      centerId: fromCenterId,
    });
  }

  /** The center answers for the store that it receives. What it validated before stays closed. */
  private async openAgain(foodDriveId: string, centerId: string): Promise<void> {
    for (const store of await this.participations.findByFoodDrive(foodDriveId)) {
      if (store.managingCenterId === centerId) {
        store.closeAnswer();
        await this.participations.save(store);
      }
    }
    await this.validations.remove(foodDriveId, centerId);
  }
}
