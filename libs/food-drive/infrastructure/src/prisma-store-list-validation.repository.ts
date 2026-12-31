import type { StoreListValidationRepository } from '@food-drive/food-drive-application';
import { Signature, type StoreListValidation } from '@food-drive/food-drive-domain';
import type { Database } from '@food-drive/shared-infrastructure';

export class PrismaStoreListValidationRepository implements StoreListValidationRepository {
  constructor(private readonly database: Database) {}

  async save({ foodDriveId, centerId, signature }: StoreListValidation): Promise<void> {
    await this.database.storeListValidation.createMany({
      data: { foodDriveId, centerId, by: signature.by, at: signature.at },
      skipDuplicates: true,
    });
  }

  async findByFoodDrive(foodDriveId: string): Promise<StoreListValidation[]> {
    const rows = await this.database.storeListValidation.findMany({
      where: { foodDriveId },
      orderBy: { centerId: 'asc' },
    });
    return rows.map(({ centerId, by, at }) => ({
      foodDriveId,
      centerId,
      signature: Signature.restore({ by, at: at.toISOString() }),
    }));
  }
}
