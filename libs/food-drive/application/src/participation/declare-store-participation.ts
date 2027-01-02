import { Signature, StoreParticipation } from '@food-drive/food-drive-domain';
import type { Clock } from '@food-drive/shared-application';
import { DomainError } from '@food-drive/shared-domain';
import type { Directory } from '../ports/directory.js';
import type { FoodDriveRepository } from '../ports/food-drive.repository.js';
import type { FoodDriveTransaction } from '../ports/food-drive-transaction.js';
import { getFoodDrive } from '../get-food-drive.js';
import type { StoreListValidationRepository } from '../ports/store-list-validation.repository.js';
import type { StoreParticipationRepository } from '../ports/store-participation.repository.js';
import { assertStoreListOpen } from './store-list.js';

export interface DeclareStoreParticipationCommand {
  foodDriveId: string;
  centerId: string;
  storeId: string;
  participates: boolean;
  /** Id of the user who gives the answer. */
  declaredBy: string;
}

/** Before the start, and until the center validates its list. */
export class DeclareStoreParticipation {
  constructor(
    private readonly transaction: FoodDriveTransaction,
    private readonly foodDrives: FoodDriveRepository,
    private readonly participations: StoreParticipationRepository,
    private readonly validations: StoreListValidationRepository,
    private readonly directory: Directory,
    private readonly clock: Clock,
  ) {}

  execute(command: DeclareStoreParticipationCommand): Promise<void> {
    return this.transaction.run(command.foodDriveId, () => this.declare(command));
  }

  private async declare(command: DeclareStoreParticipationCommand): Promise<void> {
    const foodDrive = await getFoodDrive(this.foodDrives, command.foodDriveId);
    foodDrive.assertInPreparation();

    const participation = await this.participationFor(command);
    await assertStoreListOpen(this.validations, command.foodDriveId, command.centerId);
    participation.answer(
      command.participates,
      Signature.create(command.declaredBy, this.clock.now()),
    );
    await this.participations.save(participation);
  }

  private async participationFor(
    command: DeclareStoreParticipationCommand,
  ): Promise<StoreParticipation> {
    const { foodDriveId, storeId, centerId } = command;
    const known = await this.participations.find(foodDriveId, storeId);
    if (known) {
      if (known.managingCenterId !== centerId) {
        throw new DomainError(
          'store-managed-by-another-center',
          `Store "${storeId}" is managed by center "${known.managingCenterId}" for this food drive.`,
        );
      }
      return known;
    }
    if ((await this.directory.centerOfStore(storeId)) !== centerId) {
      throw new DomainError(
        'store-not-in-center',
        `Store "${storeId}" is not attached to center "${centerId}".`,
      );
    }
    return StoreParticipation.open({ foodDriveId, storeId, managingCenterId: centerId });
  }
}
