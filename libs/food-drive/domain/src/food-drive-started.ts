/** Domain event: something that happened, told in the past tense. */
export type FoodDriveStarted = Readonly<{
  type: 'food-drive-started';
  foodDriveId: string;
  /** ISO 8601 instant, in UTC. */
  at: string;
}>;
