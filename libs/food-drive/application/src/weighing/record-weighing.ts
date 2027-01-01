import {
  Signature,
  Weighing,
  WeighingLines,
} from '@food-drive/food-drive-domain';
import type { Clock } from '@food-drive/shared-application';
import { DomainError } from '@food-drive/shared-domain';
import type { CenterProgressRepository } from '../ports/center-progress.repository.js';
import type { Directory } from '../ports/directory.js';
import type { FoodDriveRepository } from '../ports/food-drive.repository.js';
import type { FoodDriveTransaction } from '../ports/food-drive-transaction.js';
import { getFoodDrive } from '../get-food-drive.js';
import type { StoreParticipationRepository } from '../ports/store-participation.repository.js';
import type { WeighingRepository } from '../ports/weighing.repository.js';

export interface RecordWeighingCommand {
  /** Chosen once by the screen: sending the same weighing again records nothing new. */
  weighingId: string;
  foodDriveId: string;
  /** The center of the session that enters the weighing. */
  centerId: string;
  storeId: string;
  /** The product and its weight, nothing more: the family is found here, never believed. */
  lines: { productId: string; kilograms: number }[];
  /** Id of the account of the center: volunteers have no account. */
  recordedBy: string;
}

export class RecordWeighing {
  constructor(
    private readonly transaction: FoodDriveTransaction,
    private readonly foodDrives: FoodDriveRepository,
    private readonly participations: StoreParticipationRepository,
    private readonly weighings: WeighingRepository,
    private readonly progresses: CenterProgressRepository,
    private readonly directory: Directory,
    private readonly clock: Clock,
  ) {}

  execute(command: RecordWeighingCommand): Promise<{ id: string; number: number }> {
    return this.transaction.run(command.foodDriveId, () => this.record(command));
  }

  private async record(command: RecordWeighingCommand): Promise<{ id: string; number: number }> {
    const { weighingId, foodDriveId, storeId, centerId } = command;
    const lines = await this.identify(command.lines);
    const known = await this.weighings.findById(weighingId);
    if (known) {
      known.assertSameAs({ foodDriveId, storeId, centerId, lines });
      return { id: known.id, number: known.number };
    }

    const foodDrive = await getFoodDrive(this.foodDrives, foodDriveId);
    const progress = await this.progresses.find(foodDriveId, centerId);
    // Read once: what lets the weighing in also dates it.
    const now = this.clock.now();
    foodDrive.assertAcceptsWeighing({ centerReopened: progress?.isReopened ?? false }, now);
    await this.assertCanWeigh(foodDriveId, storeId, centerId);
    progress?.assertCanWeigh();

    const weighing = Weighing.record({
      id: weighingId,
      foodDriveId,
      storeId,
      centerId,
      number: (await this.weighings.countFor(foodDriveId, storeId)) + 1,
      lines,
      signature: Signature.create(command.recordedBy, now),
    });
    await this.weighings.save(weighing);
    return { id: weighing.id, number: weighing.number };
  }

  /** The center comes from the session: it only weighs its own participating stores. */
  private async assertCanWeigh(
    foodDriveId: string,
    storeId: string,
    centerId: string,
  ): Promise<void> {
    const participation = await this.participations.find(foodDriveId, storeId);
    if (participation?.status !== 'participates') {
      throw new DomainError(
        'store-not-participating',
        `Store "${storeId}" does not participate in this food drive.`,
      );
    }
    if (participation.managingCenterId !== centerId) {
      throw new DomainError(
        'store-managed-by-another-center',
        `Store "${storeId}" is managed by another center for this food drive.`,
      );
    }
  }

  private async identify(lines: RecordWeighingCommand['lines']): Promise<WeighingLines> {
    const identified = [];
    for (const { productId, kilograms } of lines) {
      const product = await this.directory.product(productId);
      if (!product) {
        throw new DomainError('product-not-found', `There is no product "${productId}".`);
      }
      identified.push({ product, kilograms });
    }
    return WeighingLines.create(identified);
  }
}
