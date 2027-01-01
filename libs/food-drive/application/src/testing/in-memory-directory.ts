import type { CatalogProduct } from '@food-drive/food-drive-domain';
import type { Directory } from '../ports/directory.js';

/** Centers and stores chosen by the test. A center may have no store. */
export class InMemoryDirectory implements Directory {
  readonly #centers: string[];
  readonly #centerByStore = new Map<string, string>();
  readonly #products = new Map<string, CatalogProduct>([
    ['beans', { id: 'beans', code: 'B1', familyId: 'canned' }],
    ['pasta', { id: 'pasta', code: 'P1', familyId: 'starches' }],
  ]);

  constructor(centerIds: string[]) {
    this.#centers = centerIds;
  }

  attach(storeId: string, centerId: string): this {
    this.#centerByStore.set(storeId, centerId);
    return this;
  }

  /** The directory changes: another code, another family, or one more product. */
  changeProduct(product: CatalogProduct): void {
    this.#products.set(product.id, product);
  }

  async products(): Promise<CatalogProduct[]> {
    return [...this.#products.values()];
  }

  async product(productId: string): Promise<CatalogProduct | undefined> {
    return this.#products.get(productId);
  }

  async centerIds(): Promise<string[]> {
    return this.#centers;
  }

  async centerOfStore(storeId: string): Promise<string | undefined> {
    return this.#centerByStore.get(storeId);
  }
}
