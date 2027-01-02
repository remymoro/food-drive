import type { DirectoryAdapters } from '@food-drive/directory-application';
import type { IdGenerator } from '@food-drive/shared-application';
import type { Database } from '@food-drive/shared-infrastructure';
import { PrismaCenterRepository } from './prisma-center.repository.js';
import { PrismaDirectoryTransaction } from './prisma-directory-transaction.js';

export { PrismaCenterRepository, PrismaDirectoryTransaction };

/** The directory, kept in PostgreSQL. */
export function prismaDirectoryAdapters(database: Database, ids: IdGenerator): DirectoryAdapters {
  return {
    transaction: new PrismaDirectoryTransaction(database),
    centers: new PrismaCenterRepository(database),
    ids,
  };
}
