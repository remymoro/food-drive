import { Signature } from '@food-drive/food-drive-domain';
import type { Clock } from '@food-drive/shared-application';
import { DomainError } from '@food-drive/shared-domain';
import type { CenterStoreListRepository } from './center-store-list.repository.js';
import type { Directory } from './directory.js';
import type { FoodDriveRepository } from './food-drive.repository.js';
import { getCenterStoreList } from './get-center-store-list.js';
import { getFoodDrive } from './get-food-drive.js';

export interface ValidateStoreListCommand {
  foodDriveId: string;
  centerId: string;
  /** Id of the user who validates. */
  validatedBy: string;
}

export class ValidateStoreList {
  constructor(
    private readonly foodDrives: FoodDriveRepository,
    private readonly storeLists: CenterStoreListRepository,
    private readonly directory: Directory,
    private readonly clock: Clock,
  ) {}

  async execute({ foodDriveId, centerId, validatedBy }: ValidateStoreListCommand): Promise<void> {
    const foodDrive = await getFoodDrive(this.foodDrives, foodDriveId);
    foodDrive.assertInPreparation();

    if (!(await this.directory.centerIds()).includes(centerId)) {
      throw new DomainError('center-not-found', `There is no active center "${centerId}".`);
    }
    const list = await getCenterStoreList(this.storeLists, foodDriveId, centerId);
    list.validate(Signature.create(validatedBy, this.clock.now()));
    await this.storeLists.save(list);
  }
}
