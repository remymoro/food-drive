import type { StoreRepository } from '@food-drive/directory-application';
import { Store } from '@food-drive/directory-domain';
import { connectionOf, type Database } from '@food-drive/shared-infrastructure';
import { toContacts, toDetails } from './details-row.js';

export class PrismaStoreRepository implements StoreRepository {
  constructor(private readonly database: Database) {}

  async findAll(): Promise<Store[]> {
    const rows = await connectionOf(this.database).store.findMany({
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    return rows.map(({ id, centerId, ...row }) =>
      Store.restore({ id, centerId, ...toDetails(row) }),
    );
  }

  async findById(id: string): Promise<Store | undefined> {
    const row = await connectionOf(this.database).store.findUnique({ where: { id } });
    return row ? Store.restore({ id, centerId: row.centerId, ...toDetails(row) }) : undefined;
  }

  async save(store: Store): Promise<void> {
    const { id, centerId, name, address, ...contacts } = store.toSnapshot();
    if (!address) {
      throw new Error('A store always has an address.');
    }
    const row = { centerId, name, ...address, ...toContacts({ name, ...contacts }) };
    await connectionOf(this.database).store.upsert({
      where: { id },
      create: { id, ...row },
      update: row,
    });
  }
}
