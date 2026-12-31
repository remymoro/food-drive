/** Domain event: a store left the food drive after the start. */
export type StoreRemoved = Readonly<{
  type: 'store-removed';
  foodDriveId: string;
  storeId: string;
  /** ISO 8601 instant, in UTC. */
  at: string;
}>;
