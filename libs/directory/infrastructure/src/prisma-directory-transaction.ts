import type { DirectoryTransaction } from '@food-drive/directory-application';
import { DomainError } from '@food-drive/shared-domain';
import {
  connectionOf,
  type Database,
  inTransaction,
  isWaitTimeout,
} from '@food-drive/shared-infrastructure';

/**
 * The table of the centers is the lock of the whole directory. Nobody else can change a center
 * or a store meanwhile, but everybody still reads them, a food drive included.
 */
export class PrismaDirectoryTransaction implements DirectoryTransaction {
  constructor(
    private readonly database: Database,
    private readonly waitMs = 5_000,
  ) {}

  async run<Result>(work: () => Promise<Result>): Promise<Result> {
    try {
      return await inTransaction(
        this.database,
        async () => {
          const connection = connectionOf(this.database);
          // Only for this transaction.
          await connection.$queryRaw`SELECT set_config('lock_timeout', ${`${this.waitMs}ms`}, true)`;
          await connection.$executeRaw`LOCK TABLE directory.center IN SHARE ROW EXCLUSIVE MODE`;
          return work();
        },
        { waitMs: this.waitMs },
      );
    } catch (error) {
      if (isWaitTimeout(error)) {
        throw new DomainError(
          'directory-busy',
          'Another change of the directory takes too long. Nothing was saved: try again.',
        );
      }
      throw error;
    }
  }
}
