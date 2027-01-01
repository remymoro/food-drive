/** Port: what this context needs to know about centers and stores. */
export interface Directory {
  /** Every active center. */
  centerIds(): Promise<string[]>;
  /** The center a store is attached to today. */
  centerOfStore(storeId: string): Promise<string | undefined>;
  /** The families a weighed product can belong to. */
  productFamilyIds(): Promise<string[]>;
}
