import type { Directory } from '@food-drive/food-drive-application';
import type { CatalogProduct } from '@food-drive/food-drive-domain';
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

  async products(): Promise<CatalogProduct[]> {
    const rows = await connectionOf(this.database).product.findMany({ orderBy: { id: 'asc' } });
    return rows.map(toCatalogProduct);
  }

  async product(productId: string): Promise<CatalogProduct | undefined> {
    const row = await connectionOf(this.database).product.findUnique({ where: { id: productId } });
    return row ? toCatalogProduct(row) : undefined;
  }
}

function toCatalogProduct(row: {
  id: string;
  code: string;
  productFamilyId: string;
}): CatalogProduct {
  return { id: row.id, code: row.code, familyId: row.productFamilyId };
}

function ids(rows: { id: string }[]): string[] {
  return rows.map(({ id }) => id);
}
