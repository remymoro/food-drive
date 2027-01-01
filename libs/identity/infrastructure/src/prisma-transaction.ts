import type { Transaction } from '@food-drive/identity-application';
import { type Database, inTransaction } from '@food-drive/shared-infrastructure';

export class PrismaTransaction implements Transaction {
  constructor(private readonly database: Database) {}

  run<Result>(work: () => Promise<Result>): Promise<Result> {
    return inTransaction(this.database, work);
  }
}
