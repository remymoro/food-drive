import type { Directory } from '@food-drive/food-drive-application';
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

  async productFamilyIds(): Promise<string[]> {
    return ids(
      await connectionOf(this.database).productFamily.findMany({
        select: { id: true },
        orderBy: { id: 'asc' },
      }),
    );
  }
}

function ids(rows: { id: string }[]): string[] {
  return rows.map(({ id }) => id);
}
