import { Signature } from '@food-drive/food-drive-domain';
import type { Clock } from '@food-drive/shared-application';
import { DomainError } from '@food-drive/shared-domain';
import type { Directory } from '../ports/directory.js';
import type { FoodDriveRepository } from '../ports/food-drive.repository.js';
import type { FoodDriveTransaction } from '../ports/food-drive-transaction.js';
import { getFoodDrive } from '../get-food-drive.js';
import type { StoreListValidationRepository } from '../ports/store-list-validation.repository.js';
import type { StoreParticipationRepository } from '../ports/store-participation.repository.js';
import { assertEveryStoreAnswered, silentStoreIds } from './store-list.js';

export interface ValidateStoreListCommand {
  foodDriveId: string;
  centerId: string;
  /** Id of the user who validates. */
  validatedBy: string;
}

/**
 * The center says that its list is ready: each of its stores has answered. A center without any
 * store validates an empty list. The administrator can do it for a center that stays silent.
 */
export class ValidateStoreList {
  constructor(
    private readonly transaction: FoodDriveTransaction,
    private readonly foodDrives: FoodDriveRepository,
    private readonly participations: StoreParticipationRepository,
    private readonly validations: StoreListValidationRepository,
    private readonly directory: Directory,
    private readonly clock: Clock,
  ) {}

  execute(command: ValidateStoreListCommand): Promise<void> {
    return this.transaction.run(command.foodDriveId, () => this.validate(command));
  }

  private async validate({
    foodDriveId,
    centerId,
    validatedBy,
  }: ValidateStoreListCommand): Promise<void> {
    const foodDrive = await getFoodDrive(this.foodDrives, foodDriveId);
    foodDrive.assertInPreparation();

    if (!(await this.directory.centerIds()).includes(centerId)) {
      throw new DomainError('center-not-found', `There is no active center "${centerId}".`);
    }
    const validations = await this.validations.findByFoodDrive(foodDriveId);
    if (validations.some((validation) => validation.centerId === centerId)) {
      throw new DomainError('store-list-already-validated', 'This list is already validated.');
    }
    assertEveryStoreAnswered(
      await silentStoreIds(this.directory, this.participations, foodDriveId, centerId),
    );
    const signature = Signature.create(validatedBy, this.clock.now());
    await this.validations.save({ foodDriveId, centerId, signature });
  }
}
