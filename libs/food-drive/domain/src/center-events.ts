/** Domain events of the entries of a center. */
export type CenterCompleted = Readonly<{
  type: 'center-completed';
  foodDriveId: string;
  centerId: string;
  /** ISO 8601 instant, in UTC. */
  at: string;
}>;

export type CenterReopened = Readonly<{
  type: 'center-reopened';
  foodDriveId: string;
  centerId: string;
  /** ISO 8601 instant, in UTC. */
  at: string;
}>;
