/** Port: what the work saves is kept entirely, or not at all. */
export interface Transaction {
  run<Result>(work: () => Promise<Result>): Promise<Result>;
}
