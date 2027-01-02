import type { Clock } from '@food-drive/shared-application';
import { DomainError } from '@food-drive/shared-domain';
import { getFoodDrive } from '../get-food-drive.js';
import type { Directory } from '../ports/directory.js';
import type { FoodDriveRepository } from '../ports/food-drive.repository.js';
import type { FoodDriveTransaction } from '../ports/food-drive-transaction.js';
import type { NotificationRepository } from '../ports/notification.repository.js';
import type { StoreListValidationRepository } from '../ports/store-list-validation.repository.js';

export interface RemindCenterCommand {
  foodDriveId: string;
  centerId: string;
}

/** The administrator asks a center for the list of stores that it has not validated yet. */
export class RemindCenter {
  constructor(
    private readonly transaction: FoodDriveTransaction,
    private readonly foodDrives: FoodDriveRepository,
    private readonly validations: StoreListValidationRepository,
    private readonly notifications: NotificationRepository,
    private readonly directory: Directory,
    private readonly clock: Clock,
  ) {}

  execute(command: RemindCenterCommand): Promise<void> {
    return this.transaction.run(command.foodDriveId, () => this.remind(command));
  }

  private async remind({ foodDriveId, centerId }: RemindCenterCommand): Promise<void> {
    (await getFoodDrive(this.foodDrives, foodDriveId)).assertInPreparation();
    if (!(await this.directory.centerIds()).includes(centerId)) {
      throw new DomainError('center-not-found', `There is no active center "${centerId}".`);
    }
    const validations = await this.validations.findByFoodDrive(foodDriveId);
    if (validations.some((validation) => validation.centerId === centerId)) {
      throw new DomainError('store-list-already-validated', 'This list is already validated.');
    }
    await assertReminderRead(this.notifications, foodDriveId, centerId);
    await this.notifications.addReminder({
      centerId,
      foodDriveId,
      type: 'store-list-awaited',
      at: this.clock.now().toISOString(),
    });
  }
}

/** A second message would not help a center that does not read the first one: better call it. */
export async function assertReminderRead(
  notifications: NotificationRepository,
  foodDriveId: string,
  centerId: string,
): Promise<void> {
  if (await notifications.hasUnread({ foodDriveId, centerId, type: 'store-list-awaited' })) {
    throw new DomainError('reminder-not-read', `Center "${centerId}" has a reminder to read.`);
  }
}
