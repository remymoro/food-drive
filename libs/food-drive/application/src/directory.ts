/** Port: what this context needs to know about centers and stores. */
export interface Directory {
  /** The center a store is attached to today. */
  centerOfStore(storeId: string): Promise<string | undefined>;
}
