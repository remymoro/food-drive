import type { FoodDriveTransaction } from '@food-drive/food-drive-application';
import { DomainError } from '@food-drive/shared-domain';
import {
  connectionOf,
  type Database,
  inTransaction,
  isWaitTimeout,
} from '@food-drive/shared-infrastructure';

/** The row of the food drive is the lock: PostgreSQL releases it at the end, whatever happens. */
export class PrismaFoodDriveTransaction implements FoodDriveTransaction {
  constructor(
    private readonly database: Database,
    private readonly waitMs = 5_000,
  ) {}

  async run<Result>(foodDriveId: string, work: () => Promise<Result>): Promise<Result> {
    try {
      return await inTransaction(
        this.database,
        async () => {
          await this.lock(foodDriveId);
          return work();
        },
        { waitMs: this.waitMs },
      );
    } catch (error) {
      if (isWaitTimeout(error)) {
        throw new DomainError(
          'food-drive-busy',
          'Another action on this food drive takes too long. Nothing was saved: try again.',
        );
      }
      throw error;
    }
  }

  private async lock(foodDriveId: string): Promise<void> {
    const connection = connectionOf(this.database);
    // Only for this transaction.
    await connection.$queryRaw`SELECT set_config('lock_timeout', ${`${this.waitMs}ms`}, true)`;
    await connection.$queryRaw`
      SELECT id FROM food_drive.food_drive WHERE id = ${foodDriveId} FOR UPDATE`;
  }
}
