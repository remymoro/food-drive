/** Port: gives a new unique identifier. */
export interface IdGenerator {
  next(): string;
}
