import type { CatalogProduct } from '@food-drive/food-drive-domain';

/** Port: what this context needs to know about centers, stores and products. */
export interface Directory {
  /** Every active center. */
  centerIds(): Promise<string[]>;
  /** The center a store is attached to today. */
  centerOfStore(storeId: string): Promise<string | undefined>;
  /** Every active product, as it is today. */
  products(): Promise<CatalogProduct[]>;
  /** The product with this id, as it is today. */
  product(productId: string): Promise<CatalogProduct | undefined>;
}
