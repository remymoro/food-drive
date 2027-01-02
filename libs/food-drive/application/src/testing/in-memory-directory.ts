import type { CatalogProduct } from '@food-drive/food-drive-domain';
import type { Directory, DirectoryProduct } from '../ports/directory.js';

/** Centers and stores chosen by the test. A center may have no store. */
export class InMemoryDirectory implements Directory {
  #centers: string[];
  readonly #centerByStore = new Map<string, string>();
  readonly #products = new Map<string, DirectoryProduct>([
    ['beans', { id: 'beans', code: 'B1', familyId: 'canned', name: 'Beans' }],
    ['pasta', { id: 'pasta', code: 'P1', familyId: 'starches', name: 'Pasta' }],
  ]);

  constructor(centerIds: string[]) {
    this.#centers = centerIds;
  }

  attach(storeId: string, centerId: string): this {
    this.#centerByStore.set(storeId, centerId);
    return this;
  }

  /** The center is no longer active. Its stores keep their link. */
  leave(centerId: string): void {
    this.#centers = this.#centers.filter((id) => id !== centerId);
  }

  /** The directory changes: another code, another family, or one more product. */
  changeProduct(product: CatalogProduct): void {
    this.#products.set(product.id, { name: product.id, ...product });
  }

  async products(): Promise<DirectoryProduct[]> {
    return [...this.#products.values()];
  }

  async centerIds(): Promise<string[]> {
    return this.#centers;
  }

  async stores(): Promise<{ id: string; centerId: string }[]> {
    return [...this.#centerByStore].map(([id, centerId]) => ({ id, centerId }));
  }

  async centerOfStore(storeId: string): Promise<string | undefined> {
    return this.#centerByStore.get(storeId);
  }
}
