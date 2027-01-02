import type { Directory, DirectoryProduct } from '@food-drive/food-drive-application';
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

  async stores(): Promise<{ id: string; centerId: string }[]> {
    return connectionOf(this.database).store.findMany({
      select: { id: true, centerId: true },
      orderBy: { id: 'asc' },
    });
  }

  async products(): Promise<DirectoryProduct[]> {
    const rows = await connectionOf(this.database).product.findMany({ orderBy: { id: 'asc' } });
    return rows.map(({ id, code, name, productFamilyId }) => ({
      id,
      code,
      name,
      familyId: productFamilyId,
    }));
  }
}

function ids(rows: { id: string }[]): string[] {
  return rows.map(({ id }) => id);
}
