import {
  Signature,
  Weighing,
  WeighingLines,
  type WeighingLineSnapshot,
} from '@food-drive/food-drive-domain';
import type { Clock } from '@food-drive/shared-application';
import { DomainError } from '@food-drive/shared-domain';
import type { Directory } from './directory.js';
import type { FoodDriveRepository } from './food-drive.repository.js';
import { getFoodDrive } from './get-food-drive.js';
import type { IdGenerator } from './id-generator.js';
import type { WeighingRepository } from './weighing.repository.js';

export interface RecordWeighingCommand {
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
    private readonly foodDrives: FoodDriveRepository,
    private readonly weighings: WeighingRepository,
    private readonly directory: Directory,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(command: RecordWeighingCommand): Promise<{ id: string; number: number }> {
    const { foodDriveId, storeId, centerId } = command;
    const foodDrive = await getFoodDrive(this.foodDrives, foodDriveId);
    foodDrive.assertRunning();

    const lines = WeighingLines.create(command.lines);
    await this.assertKnownFamilies(lines);

    const weighing = Weighing.record({
      id: this.ids.next(),
      foodDriveId,
      storeId,
      centerId,
      number: (await this.weighings.countFor(foodDriveId, storeId)) + 1,
      lines,
      signature: Signature.create(command.recordedBy, this.clock.now()),
    });
    await this.weighings.save(weighing);
    return { id: weighing.id, number: weighing.number };
  }

  private async assertKnownFamilies(lines: WeighingLines): Promise<void> {
    const known = await this.directory.productFamilyIds();
    const unknown = lines.productFamilyIds.find((id) => !known.includes(id));
    if (unknown !== undefined) {
      throw new DomainError('product-family-not-found', `There is no product family "${unknown}".`);
    }
  }
}
