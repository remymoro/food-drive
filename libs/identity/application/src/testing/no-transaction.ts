import type { Transaction } from '../transaction.js';

/** Only does the work: taking back what was saved is tested on the real database. */
export class NoTransaction implements Transaction {
  run<Result>(work: () => Promise<Result>): Promise<Result> {
    return work();
  }
}
