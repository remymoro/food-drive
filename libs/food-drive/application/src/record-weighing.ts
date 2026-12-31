import {
  Signature,
  Weighing,
  WeighingLines,
  type WeighingLineSnapshot,
} from '@food-drive/food-drive-domain';
import type { Clock } from '@food-drive/shared-application';
import { DomainError } from '@food-drive/shared-domain';
import type { CenterProgressRepository } from './center-progress.repository.js';
import type { Directory } from './directory.js';
import type { FoodDriveRepository } from './food-drive.repository.js';
import type { FoodDriveTransaction } from './food-drive-transaction.js';
import { getFoodDrive } from './get-food-drive.js';
import type { StoreParticipationRepository } from './store-participation.repository.js';
import type { WeighingRepository } from './weighing.repository.js';

export interface RecordWeighingCommand {
  /** Chosen once by the screen: sending the same weighing again records nothing new. */
  weighingId: string;
  foodDriveId: string;
  /** The center of the session that enters the weighing. */
  centerId: string;
  storeId: string;
  lines: WeighingLineSnapshot[];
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

  async execute(command: RecordWeighingCommand): Promise<{ id: string; number: number }> {
    const { weighingId, foodDriveId, storeId, centerId } = command;
    const lines = WeighingLines.create(command.lines);
    const known = await this.weighings.findById(weighingId);
    if (known) {
      known.assertSameAs({ foodDriveId, storeId, centerId, lines });
      return { id: known.id, number: known.number };
    }
    return this.transaction.run(foodDriveId, () => this.record(command, lines));
  }

  private async record(
    { weighingId, foodDriveId, storeId, centerId, recordedBy }: RecordWeighingCommand,
    lines: WeighingLines,
  ): Promise<{ id: string; number: number }> {
    const foodDrive = await getFoodDrive(this.foodDrives, foodDriveId);
    const progress = await this.progresses.find(foodDriveId, centerId);
    foodDrive.assertAcceptsWeighing(
      { centerReopened: progress?.isReopened ?? false },
      this.clock.now(),
    );
    await this.assertCanWeigh(foodDriveId, storeId, centerId);
    progress?.assertCanWeigh();
    await this.assertKnownFamilies(lines);

    const weighing = Weighing.record({
      id: weighingId,
      foodDriveId,
      storeId,
      centerId,
      number: (await this.weighings.countFor(foodDriveId, storeId)) + 1,
      lines,
      signature: Signature.create(recordedBy, this.clock.now()),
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

  private async assertKnownFamilies(lines: WeighingLines): Promise<void> {
    const known = await this.directory.productFamilyIds();
    const unknown = lines.productFamilyIds.find((id) => !known.includes(id));
    if (unknown !== undefined) {
      throw new DomainError('product-family-not-found', `There is no product family "${unknown}".`);
    }
  }
}
