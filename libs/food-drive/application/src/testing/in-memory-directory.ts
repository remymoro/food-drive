import type { Directory } from '../directory.js';

/** Centers and their stores, chosen by the test. */
export class InMemoryDirectory implements Directory {
  readonly #centerByStore = new Map<string, string>();

  attach(storeId: string, centerId: string): this {
    this.#centerByStore.set(storeId, centerId);
    return this;
  }

  async centerOfStore(storeId: string): Promise<string | undefined> {
    return this.#centerByStore.get(storeId);
  }
}
