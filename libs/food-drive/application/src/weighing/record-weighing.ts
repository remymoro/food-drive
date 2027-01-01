import {
  Signature,
  Weighing,
  WeighingLines,
} from '@food-drive/food-drive-domain';
import type { Clock } from '@food-drive/shared-application';
import { DomainError } from '@food-drive/shared-domain';
import type { CenterProgressRepository } from '../ports/center-progress.repository.js';
import type { FoodDriveCatalogRepository } from '../ports/food-drive-catalog.repository.js';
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
    private readonly catalogs: FoodDriveCatalogRepository,
    private readonly clock: Clock,
  ) {}

  execute(command: RecordWeighingCommand): Promise<{ id: string; number: number }> {
    return this.transaction.run(command.foodDriveId, () => this.record(command));
  }

  private async record(command: RecordWeighingCommand): Promise<{ id: string; number: number }> {
    const { weighingId, foodDriveId, storeId, centerId } = command;
    const known = await this.weighings.findById(weighingId);
    if (known) {
      known.assertSameAs({ foodDriveId, storeId, centerId, lines: command.lines });
      return { id: known.id, number: known.number };
    }

    const foodDrive = await getFoodDrive(this.foodDrives, foodDriveId);
    const progress = await this.progresses.find(foodDriveId, centerId);
    // Read once: what lets the weighing in also dates it.
    const now = this.clock.now();
    foodDrive.assertAcceptsWeighing({ centerReopened: progress?.isReopened ?? false }, now);
    await this.assertCanWeigh(foodDriveId, storeId, centerId);
    progress?.assertCanWeigh();
    const lines = await this.identify(foodDriveId, command.lines);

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

  /** In the catalog of this food drive only: the directory may already be one year further. */
  private async identify(
    foodDriveId: string,
    lines: RecordWeighingCommand['lines'],
  ): Promise<WeighingLines> {
    const catalog = await this.catalogs.find(foodDriveId);
    if (!catalog) {
      throw new DomainError('catalog-not-frozen', 'The products are known once it starts.');
    }
    return WeighingLines.create(
      lines.map(({ productId, kilograms }) => ({
        product: catalog.product(productId),
        kilograms,
      })),
    );
  }
}
