import type { CenterRepository } from '@food-drive/directory-application';
import { Center } from '@food-drive/directory-domain';
import { connectionOf, type Database } from '@food-drive/shared-infrastructure';
import { toContacts, toDetails } from './details-row.js';

export class PrismaCenterRepository implements CenterRepository {
  constructor(private readonly database: Database) {}

  async findAll(): Promise<Center[]> {
    const rows = await connectionOf(this.database).center.findMany({
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
    return rows.map(({ id, ...row }) => Center.restore({ id, ...toDetails(row) }));
  }

  async findById(id: string): Promise<Center | undefined> {
    const row = await connectionOf(this.database).center.findUnique({ where: { id } });
    return row ? Center.restore({ id, ...toDetails(row) }) : undefined;
  }

  async save(center: Center): Promise<void> {
    const { id, name, address, ...contacts } = center.toSnapshot();
    const row = { name, ...address, ...toContacts({ name, ...contacts }) };
    await connectionOf(this.database).center.upsert({
      where: { id },
      create: { id, ...row },
      update: row,
    });
  }
}
