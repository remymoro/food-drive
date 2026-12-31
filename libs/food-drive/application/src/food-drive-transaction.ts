/**
 * Port: runs one action on a food drive, entirely or not at all. Another action on
 * the same food drive waits for its turn, so what an action has read stays true
 * until it has saved. Refuses with `food-drive-busy` an action that waits too long.
 */
export interface FoodDriveTransaction {
  run<Result>(foodDriveId: string, work: () => Promise<Result>): Promise<Result>;
}
