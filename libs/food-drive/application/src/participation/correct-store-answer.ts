import { Reason, Signature } from '@food-drive/food-drive-domain';
import type { Clock } from '@food-drive/shared-application';
import type { Directory } from '../ports/directory.js';
import type { FoodDriveRepository } from '../ports/food-drive.repository.js';
import type { FoodDriveTransaction } from '../ports/food-drive-transaction.js';
import { getFoodDrive } from '../get-food-drive.js';
import { participationOf } from './participation-of.js';
import type { StoreParticipationRepository } from '../ports/store-participation.repository.js';

export interface CorrectStoreAnswerCommand {
  foodDriveId: string;
  storeId: string;
  participates: boolean;
  reason: string;
  /** Id of the administrator. */
  correctedBy: string;
}

export class CorrectStoreAnswer {
  constructor(
    private readonly transaction: FoodDriveTransaction,
    private readonly foodDrives: FoodDriveRepository,
    private readonly participations: StoreParticipationRepository,
    private readonly directory: Directory,
    private readonly clock: Clock,
  ) {}

  execute(command: CorrectStoreAnswerCommand): Promise<void> {
    return this.transaction.run(command.foodDriveId, () => this.correct(command));
  }

  private async correct(command: CorrectStoreAnswerCommand): Promise<void> {
    const foodDrive = await getFoodDrive(this.foodDrives, command.foodDriveId);
    foodDrive.assertInPreparation();
    const reason = Reason.create(command.reason);

    const participation = await participationOf(
      this.participations,
      this.directory,
      command.foodDriveId,
      command.storeId,
    );
    participation.correct(
      command.participates,
      reason,
      Signature.create(command.correctedBy, this.clock.now()),
    );
    await this.participations.save(participation);
  }
}
