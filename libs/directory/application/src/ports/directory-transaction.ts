/** Runs one change of the directory at a time, entirely or not at all. */
export interface DirectoryTransaction {
  run<Result>(work: () => Promise<Result>): Promise<Result>;
}
