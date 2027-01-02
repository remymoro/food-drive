import { type EntryDetailsInput, Store, type StoreSnapshot } from '@food-drive/directory-domain';
import type { IdGenerator } from '@food-drive/shared-application';
import { DomainError } from '@food-drive/shared-domain';
import type { CenterRepository } from './ports/center.repository.js';
import type { DirectoryTransaction } from './ports/directory-transaction.js';
import type { StoreRepository } from './ports/store.repository.js';

export class ListStores {
  constructor(private readonly stores: StoreRepository) {}

  async execute(): Promise<StoreSnapshot[]> {
    return (await this.stores.findAll()).map((store) => store.toSnapshot());
  }
}

export class CreateStore {
  constructor(
    private readonly transaction: DirectoryTransaction,
    private readonly stores: StoreRepository,
    private readonly centers: CenterRepository,
    private readonly ids: IdGenerator,
  ) {}

  /** @returns the id of the new store */
  execute(command: EntryDetailsInput & { centerId: string }): Promise<string> {
    return this.transaction.run(async () => {
      if (!(await this.centers.findById(command.centerId))) {
        throw new DomainError('center-not-found', `There is no center "${command.centerId}".`);
      }
      const store = Store.create({ ...command, id: this.ids.next() });
      await assertOnlyOne(this.stores, store);
      await this.stores.save(store);
      return store.id;
    });
  }
}

export class EditStore {
  constructor(
    private readonly transaction: DirectoryTransaction,
    private readonly stores: StoreRepository,
  ) {}

  /** Every detail is given: an empty phone or e-mail is removed. The center stays the same. */
  execute({ storeId, ...details }: EntryDetailsInput & { storeId: string }): Promise<void> {
    return this.transaction.run(async () => {
      const store = await this.stores.findById(storeId);
      if (!store) {
        throw new DomainError('store-not-found', `There is no store "${storeId}".`);
      }
      const before = Store.restore(store.toSnapshot());
      store.edit(details);
      // Two entries that were already the same can still have their phone changed.
      if (!store.isSamePlaceAs(before)) {
        await assertOnlyOne(this.stores, store);
      }
      await this.stores.save(store);
    });
  }
}

/** In the whole directory: two centers never share a store. */
async function assertOnlyOne(stores: StoreRepository, store: Store): Promise<void> {
  const others = (await stores.findAll()).filter(({ id }) => id !== store.id);
  if (others.some((other) => other.isSamePlaceAs(store))) {
    throw new DomainError('store-duplicate', 'This store is already there, at this address.');
  }
}
