import type { FoodDriveCatalog } from '@food-drive/food-drive-domain';

/** Port: one catalog for each food drive, from its start. */
export interface FoodDriveCatalogRepository {
  /** Refuses with `catalog-already-frozen`: a catalog is never replaced, nor completed. */
  add(catalog: FoodDriveCatalog): Promise<void>;
  /** Nothing before the start. */
  find(foodDriveId: string): Promise<FoodDriveCatalog | undefined>;
}
