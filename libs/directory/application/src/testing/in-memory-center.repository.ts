import { Center, type CenterSnapshot } from '@food-drive/directory-domain';
import type { CenterRepository } from '../ports/center.repository.js';

/** Keeps copies, like a database: a change that is not saved is lost. */
export class InMemoryCenterRepository implements CenterRepository {
  readonly #rows = new Map<string, CenterSnapshot>();

  async findAll(): Promise<Center[]> {
    return [...this.#rows.values()]
      .sort((one, other) => one.name.localeCompare(other.name))
      .map((row) => Center.restore(row));
  }

  async findById(id: string): Promise<Center | undefined> {
    const row = this.#rows.get(id);
    return row && Center.restore(row);
  }

  async save(center: Center): Promise<void> {
    this.#rows.set(center.id, center.toSnapshot());
  }
}
