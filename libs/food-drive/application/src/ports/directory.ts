import type { CatalogProduct } from '@food-drive/food-drive-domain';

/** A product of the directory. Its name stays there: a food drive only keeps the rest. */
export interface DirectoryProduct extends CatalogProduct {
  name: string;
}

/** Port: what this context needs to know about centers, stores and products. */
export interface Directory {
  /** Every active center. */
  centerIds(): Promise<string[]>;
  /** The center a store is attached to today. */
  centerOfStore(storeId: string): Promise<string | undefined>;
  /** Every active store, with the center it is attached to today. */
  stores(): Promise<{ id: string; centerId: string }[]>;
  /** Every active product, as it is today. */
  products(): Promise<DirectoryProduct[]>;
}
