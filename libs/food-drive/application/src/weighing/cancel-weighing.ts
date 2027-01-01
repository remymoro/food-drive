import { Reason, Signature, type Weighing } from '@food-drive/food-drive-domain';
import type { Clock } from '@food-drive/shared-application';
import { DomainError } from '@food-drive/shared-domain';
import type { CenterProgressRepository } from '../ports/center-progress.repository.js';
import type { FoodDriveRepository } from '../ports/food-drive.repository.js';
import type { FoodDriveTransaction } from '../ports/food-drive-transaction.js';
import { getFoodDrive } from '../get-food-drive.js';
import type { Viewer } from '../viewer.js';
import type { WeighingRepository } from '../ports/weighing.repository.js';

export interface CancelWeighingCommand {
  weighingId: string;
  reason: string;
  /** Comes from the session: a center only cancels its own weighings. */
  actor: Viewer;
  /** Id of the account. */
  cancelledBy: string;
}

/** Possible while the entries of the center are open, for the administrator too. */
export class CancelWeighing {
  constructor(
    private readonly transaction: FoodDriveTransaction,
    private readonly foodDrives: FoodDriveRepository,
    private readonly weighings: WeighingRepository,
    private readonly progresses: CenterProgressRepository,
    private readonly clock: Clock,
  ) {}

  async execute(command: CancelWeighingCommand): Promise<void> {
    // Read twice: first to know the food drive, then again once it is the turn of the action.
    const { foodDriveId } = await this.find(command.weighingId);
    return this.transaction.run(foodDriveId, () => this.cancel(command));
  }

  private async cancel({
    weighingId,
    reason,
    actor,
    cancelledBy,
  }: CancelWeighingCommand): Promise<void> {
    const weighing = await this.find(weighingId);
    const { foodDriveId, centerId } = weighing;
    if (actor.role === 'center' && actor.centerId !== centerId) {
      throw new DomainError(
        'weighing-of-another-center',
        'A center only cancels its own weighings.',
      );
    }

    const now = this.clock.now();
    const foodDrive = await getFoodDrive(this.foodDrives, foodDriveId);
    const progress = await this.progresses.find(foodDriveId, centerId);
    foodDrive.assertAcceptsWeighing({ centerReopened: progress?.isReopened ?? false }, now);
    progress?.assertCanWeigh();

    weighing.cancel(Reason.create(reason), Signature.create(cancelledBy, now));
    await this.weighings.save(weighing);
  }

  private async find(weighingId: string): Promise<Weighing> {
    const weighing = await this.weighings.findById(weighingId);
    if (!weighing) {
      throw new DomainError('weighing-not-found', `There is no weighing "${weighingId}".`);
    }
    return weighing;
  }
}
