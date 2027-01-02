import { Center, type CenterSnapshot, type EntryDetailsInput } from '@food-drive/directory-domain';
import type { IdGenerator } from '@food-drive/shared-application';
import { DomainError } from '@food-drive/shared-domain';
import type { CenterRepository } from './ports/center.repository.js';
import type { DirectoryTransaction } from './ports/directory-transaction.js';

export class ListCenters {
  constructor(private readonly centers: CenterRepository) {}

  async execute(): Promise<CenterSnapshot[]> {
    return (await this.centers.findAll()).map((center) => center.toSnapshot());
  }
}

export class CreateCenter {
  constructor(
    private readonly transaction: DirectoryTransaction,
    private readonly centers: CenterRepository,
    private readonly ids: IdGenerator,
  ) {}

  /** @returns the id of the new center */
  execute(details: EntryDetailsInput): Promise<string> {
    return this.transaction.run(async () => {
      const center = Center.create({ ...details, id: this.ids.next() });
      await assertOnlyOne(this.centers, center);
      await this.centers.save(center);
      return center.id;
    });
  }
}

export class EditCenter {
  constructor(
    private readonly transaction: DirectoryTransaction,
    private readonly centers: CenterRepository,
  ) {}

  /** Every detail is given: an empty phone or e-mail is removed. */
  execute({ centerId, ...details }: EntryDetailsInput & { centerId: string }): Promise<void> {
    return this.transaction.run(async () => {
      const center = await this.centers.findById(centerId);
      if (!center) {
        throw new DomainError('center-not-found', `There is no center "${centerId}".`);
      }
      const before = Center.restore(center.toSnapshot());
      center.edit(details);
      // Two entries that were already the same can still have their phone changed.
      if (!center.isSamePlaceAs(before)) {
        await assertOnlyOne(this.centers, center);
      }
      await this.centers.save(center);
    });
  }
}

async function assertOnlyOne(centers: CenterRepository, center: Center): Promise<void> {
  const others = (await centers.findAll()).filter(({ id }) => id !== center.id);
  if (others.some((other) => other.isSamePlaceAs(center))) {
    throw new DomainError('center-duplicate', 'This center is already there, at this address.');
  }
}
