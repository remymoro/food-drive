import type { Directory } from '../ports/directory.js';

/** Centers and stores chosen by the test. A center may have no store. */
export class InMemoryDirectory implements Directory {
  readonly #centers: string[];
  readonly #centerByStore = new Map<string, string>();

  constructor(centerIds: string[]) {
    this.#centers = centerIds;
  }

  attach(storeId: string, centerId: string): this {
    this.#centerByStore.set(storeId, centerId);
    return this;
  }

  async productFamilyIds(): Promise<string[]> {
    return ['canned', 'pasta'];
  }

  async centerIds(): Promise<string[]> {
    return this.#centers;
  }

  async centerOfStore(storeId: string): Promise<string | undefined> {
    return this.#centerByStore.get(storeId);
  }
}
