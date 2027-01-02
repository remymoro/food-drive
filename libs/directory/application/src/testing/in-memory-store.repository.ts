import { Store, type StoreSnapshot } from '@food-drive/directory-domain';
import type { StoreRepository } from '../ports/store.repository.js';

/** Keeps copies, like a database: a change that is not saved is lost. */
export class InMemoryStoreRepository implements StoreRepository {
  readonly #rows = new Map<string, StoreSnapshot>();

  async findAll(): Promise<Store[]> {
    return [...this.#rows.values()]
      .sort((one, other) => one.name.localeCompare(other.name))
      .map((row) => Store.restore(row));
  }

  async findById(id: string): Promise<Store | undefined> {
    const row = this.#rows.get(id);
    return row && Store.restore(row);
  }

  async save(store: Store): Promise<void> {
    this.#rows.set(store.id, store.toSnapshot());
  }
}
