import {
  EntryDetails,
  type EntryDetailsInput,
  type EntryDetailsSnapshot,
} from './entry-details.js';

export interface StoreSnapshot extends EntryDetailsSnapshot {
  id: string;
  centerId: string;
}

/**
 * A shop attached to one center. Editing it only corrects a mistake, since its name shows in
 * every year: a shop that changes brand is another store.
 */
export class Store {
  private constructor(
    readonly id: string,
    readonly centerId: string,
    private details: EntryDetails,
  ) {}

  static create({
    id,
    centerId,
    ...input
  }: EntryDetailsInput & { id: string; centerId: string }): Store {
    return new Store(id, centerId, EntryDetails.create(input));
  }

  static restore({ id, centerId, ...details }: StoreSnapshot): Store {
    return new Store(id, centerId, EntryDetails.restore(details));
  }

  edit(input: EntryDetailsInput): void {
    this.details = EntryDetails.create(input);
  }

  isSamePlaceAs(other: Store): boolean {
    return this.details.isSamePlaceAs(other.details);
  }

  toSnapshot(): StoreSnapshot {
    return { id: this.id, centerId: this.centerId, ...this.details.toSnapshot() };
  }
}
