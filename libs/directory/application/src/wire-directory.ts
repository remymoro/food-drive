import type { IdGenerator } from '@food-drive/shared-application';
import { CreateCenter, EditCenter, ListCenters } from './centers.js';
import type { CenterRepository } from './ports/center.repository.js';
import type { DirectoryTransaction } from './ports/directory-transaction.js';
import type { StoreRepository } from './ports/store.repository.js';
import { CreateStore, EditStore, ListStores } from './stores.js';

export interface DirectoryAdapters {
  transaction: DirectoryTransaction;
  centers: CenterRepository;
  stores: StoreRepository;
  ids: IdGenerator;
}

/** Everything that can be done in the directory. */
export function wireDirectory({ transaction, centers, stores, ids }: DirectoryAdapters) {
  return {
    listCenters: new ListCenters(centers),
    createCenter: new CreateCenter(transaction, centers, ids),
    editCenter: new EditCenter(transaction, centers),
    listStores: new ListStores(stores),
    createStore: new CreateStore(transaction, stores, centers, ids),
    editStore: new EditStore(transaction, stores),
  };
}
