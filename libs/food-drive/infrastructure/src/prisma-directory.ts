import type { Directory } from '@food-drive/food-drive-application';
import type { WeighedProduct } from '@food-drive/food-drive-domain';
import { connectionOf, type Database } from '@food-drive/shared-infrastructure';

/** The only place where the food drive reads the tables of the directory. */
export class PrismaDirectory implements Directory {
  constructor(private readonly database: Database) {}

  async centerIds(): Promise<string[]> {
    return ids(
      await connectionOf(this.database).center.findMany({
        select: { id: true },
        orderBy: { id: 'asc' },
      }),
    );
  }

  async centerOfStore(storeId: string): Promise<string | undefined> {
    const store = await connectionOf(this.database).store.findUnique({ where: { id: storeId } });
    return store?.centerId;
  }

  async product(productId: string): Promise<WeighedProduct | undefined> {
    const row = await connectionOf(this.database).product.findUnique({ where: { id: productId } });
    return row ? { id: row.id, code: row.code, familyId: row.productFamilyId } : undefined;
  }
}

function ids(rows: { id: string }[]): string[] {
  return rows.map(({ id }) => id);
}
