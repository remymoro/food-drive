import type { FoodDriveCatalogRepository } from '@food-drive/food-drive-application';
import { FoodDriveCatalog } from '@food-drive/food-drive-domain';
import { DomainError } from '@food-drive/shared-domain';
import { connectionOf, type Database, isUniqueViolation } from '@food-drive/shared-infrastructure';

/** Rows are only ever added: nothing here changes or removes a product of a food drive. */
export class PrismaFoodDriveCatalogRepository implements FoodDriveCatalogRepository {
  constructor(private readonly database: Database) {}

  async add(catalog: FoodDriveCatalog): Promise<void> {
    const { foodDriveId, frozenAt, products } = catalog.toSnapshot();
    try {
      // One nested write: the catalog and its products are kept together, or not at all.
      await connectionOf(this.database).foodDriveCatalog.create({
        data: {
          foodDriveId,
          ...(frozenAt !== undefined && { frozenAt }),
          products: {
            createMany: {
              data: products.map(({ id, code, familyId }) => ({
                productId: id,
                code,
                productFamilyId: familyId,
              })),
            },
          },
        },
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new DomainError(
          'catalog-already-frozen',
          'This food drive already has its products.',
        );
      }
      throw error;
    }
  }

  async find(foodDriveId: string): Promise<FoodDriveCatalog | undefined> {
    const row = await connectionOf(this.database).foodDriveCatalog.findUnique({
      where: { foodDriveId },
      include: { products: { orderBy: { productId: 'asc' } } },
    });
    return row
      ? FoodDriveCatalog.restore({
          foodDriveId,
          ...(row.frozenAt && { frozenAt: row.frozenAt.toISOString() }),
          products: row.products.map(({ productId, code, productFamilyId }) => ({
            id: productId,
            code,
            familyId: productFamilyId,
          })),
        })
      : undefined;
  }
}
