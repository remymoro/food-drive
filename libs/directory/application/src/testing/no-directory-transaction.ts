import type { DirectoryTransaction } from '../ports/directory-transaction.js';

/** In memory nothing runs at the same time. */
export class NoDirectoryTransaction implements DirectoryTransaction {
  run<Result>(work: () => Promise<Result>): Promise<Result> {
    return work();
  }
}
