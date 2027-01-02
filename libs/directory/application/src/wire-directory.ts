import type { IdGenerator } from '@food-drive/shared-application';
import { CreateCenter, EditCenter, ListCenters } from './centers.js';
import type { CenterRepository } from './ports/center.repository.js';
import type { DirectoryTransaction } from './ports/directory-transaction.js';

export interface DirectoryAdapters {
  transaction: DirectoryTransaction;
  centers: CenterRepository;
  ids: IdGenerator;
}

/** Everything that can be done in the directory. */
export function wireDirectory({ transaction, centers, ids }: DirectoryAdapters) {
  return {
    listCenters: new ListCenters(centers),
    createCenter: new CreateCenter(transaction, centers, ids),
    editCenter: new EditCenter(transaction, centers),
  };
}
