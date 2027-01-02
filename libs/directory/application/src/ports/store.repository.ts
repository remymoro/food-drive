import type { Store } from '@food-drive/directory-domain';

export interface StoreRepository {
  /** In the order of their names. */
  findAll(): Promise<Store[]>;
  findById(id: string): Promise<Store | undefined>;
  save(store: Store): Promise<void>;
}
