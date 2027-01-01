import { DomainError } from '@food-drive/shared-domain';

/** A product as one food drive knows it: its code and its family never move there. */
export interface CatalogProduct {
  id: string;
  code: string;
  familyId: string;
}

/** Plain data, the only shape that leaves the domain to be stored. */
export interface FoodDriveCatalogSnapshot {
  foodDriveId: string;
  /** Absent when the food drive started before the catalogs: its own was put together later. */
  frozenAt?: string;
  products: CatalogProduct[];
}

/**
 * The products that one food drive weighs, taken from the directory when it starts. It never
 * changes afterwards: the directory can prepare the next year, and a food drive reopened much
 * later still finds the products of its own year.
 */
export class FoodDriveCatalog {
  private constructor(private readonly data: FoodDriveCatalogSnapshot) {}

  /**
   * Nothing can be added later, so an empty catalog would only refuse every weighing.
   * @param now the current instant, given by the clock of the use case
   */
  static freeze(
    { foodDriveId, products }: { foodDriveId: string; products: readonly CatalogProduct[] },
    now: Date,
  ): FoodDriveCatalog {
    if (products.length === 0) {
      throw new DomainError(
        'food-drive-without-product',
        'A food drive needs at least one product to start.',
      );
    }
    return FoodDriveCatalog.restore({
      foodDriveId,
      frozenAt: now.toISOString(),
      // Nothing more than these three: a name given along is not part of the picture.
      products: products.map(({ id, code, familyId }) => ({ id, code, familyId })),
    });
  }

  static restore(snapshot: FoodDriveCatalogSnapshot): FoodDriveCatalog {
    return new FoodDriveCatalog(structuredClone(snapshot));
  }

  get foodDriveId(): string {
    return this.data.foodDriveId;
  }

  /** Refuses with `product-not-found` what this food drive does not weigh. */
  product(productId: string): CatalogProduct {
    const product = this.data.products.find(({ id }) => id === productId);
    if (!product) {
      throw new DomainError(
        'product-not-found',
        `This food drive has no product "${productId}".`,
      );
    }
    return { ...product };
  }

  toSnapshot(): FoodDriveCatalogSnapshot {
    return structuredClone(this.data);
  }
}
