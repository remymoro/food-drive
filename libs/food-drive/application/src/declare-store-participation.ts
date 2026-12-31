import { Signature } from '@food-drive/food-drive-domain';
import type { Clock } from '@food-drive/shared-application';
import { DomainError } from '@food-drive/shared-domain';
import type { CenterStoreListRepository } from './center-store-list.repository.js';
import type { Directory } from './directory.js';
import type { FoodDriveRepository } from './food-drive.repository.js';
import { getCenterStoreList } from './get-center-store-list.js';
import { getFoodDrive } from './get-food-drive.js';

export interface DeclareStoreParticipationCommand {
  foodDriveId: string;
  centerId: string;
  storeId: string;
  participates: boolean;
  /** Id of the user who gives the answer. */
  declaredBy: string;
}

export class DeclareStoreParticipation {
  constructor(
    private readonly foodDrives: FoodDriveRepository,
    private readonly storeLists: CenterStoreListRepository,
    private readonly directory: Directory,
    private readonly clock: Clock,
  ) {}

  async execute(command: DeclareStoreParticipationCommand): Promise<void> {
    const { foodDriveId, centerId, storeId } = command;
    const foodDrive = await getFoodDrive(this.foodDrives, foodDriveId);
    foodDrive.assertInPreparation();

    if ((await this.directory.centerOfStore(storeId)) !== centerId) {
      throw new DomainError(
        'store-not-in-center',
        `Store "${storeId}" is not attached to center "${centerId}".`,
      );
    }
    const list = await getCenterStoreList(this.storeLists, foodDriveId, centerId);
    list.declare(
      storeId,
      command.participates,
      Signature.create(command.declaredBy, this.clock.now()),
    );
    await this.storeLists.save(list);
  }
}
