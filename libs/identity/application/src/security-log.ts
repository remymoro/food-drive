/** Something to look at after a doubt. Never a password, nor what was typed as a login. */
export interface SecurityEvent {
  type: 'signed-in' | 'sign-in-refused' | 'administrator-acted';
  at: Date;
  /** Where it comes from on the network. */
  address: string;
  /** None when nobody has the login that was typed. */
  accountId?: string;
  /** What the administrator asked for: the method and the path of the request. */
  action?: string;
}

/** Port: where security events are kept. */
export interface SecurityLog {
  add(event: SecurityEvent): Promise<void>;
  removeBefore(instant: Date): Promise<void>;
}
