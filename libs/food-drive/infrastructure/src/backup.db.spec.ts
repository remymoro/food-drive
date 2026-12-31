import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { FoodDrive, type FoodDriveSnapshot } from '@food-drive/food-drive-domain';
import { createTestDatabase } from '@food-drive/shared-infrastructure/testing';
import { expect, it } from 'vitest';
import { PrismaFoodDriveRepository } from './index.js';

const run = promisify(execFile);

/** Uses pg_dump and pg_restore, as the real backups will. */
it('a backup gives back the same food drive in another database', async () => {
  const snapshot: FoodDriveSnapshot = {
    id: 'drive-2027',
    name: 'Collecte 2027',
    startDay: '2027-02-05',
    endDay: '2027-03-15',
    status: 'finished',
    closureHistory: [{ type: 'closed', by: 'admin-1', at: '2027-03-16T10:00:00.000Z' }],
  };
  const source = await createTestDatabase();
  const target = await createTestDatabase();
  const folder = await mkdtemp(join(tmpdir(), 'food-drive-backup-'));
  try {
    const file = join(folder, 'backup.dump');
    await new PrismaFoodDriveRepository(source.database).save(FoodDrive.restore(snapshot));

    await run('pg_dump', ['--format=custom', `--file=${file}`, source.url]);
    await run('pg_restore', ['--clean', '--if-exists', '--exit-on-error', `--dbname=${target.url}`, file]);

    const restored = await new PrismaFoodDriveRepository(target.database).findById('drive-2027');
    expect(restored?.toSnapshot()).toEqual(snapshot);
  } finally {
    await rm(folder, { recursive: true });
    await source.drop();
    await target.drop();
  }
});
