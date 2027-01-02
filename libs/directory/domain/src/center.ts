import {
  EntryDetails,
  type EntryDetailsInput,
  type EntryDetailsSnapshot,
} from './entry-details.js';

export interface CenterSnapshot extends EntryDetailsSnapshot {
  id: string;
}

/** A local branch. Its name is never copied: a corrected mistake shows in every year. */
export class Center {
  private constructor(
    readonly id: string,
    private details: EntryDetails,
  ) {}

  static create({ id, ...input }: EntryDetailsInput & { id: string }): Center {
    return new Center(id, EntryDetails.create(input));
  }

  static restore({ id, ...details }: CenterSnapshot): Center {
    return new Center(id, EntryDetails.restore(details));
  }

  edit(input: EntryDetailsInput): void {
    this.details = EntryDetails.create(input);
  }

  isSamePlaceAs(other: Center): boolean {
    return this.details.isSamePlaceAs(other.details);
  }

  toSnapshot(): CenterSnapshot {
    return { id: this.id, ...this.details.toSnapshot() };
  }
}
