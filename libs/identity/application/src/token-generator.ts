/** Port: gives a secret that nobody can guess. */
export interface TokenGenerator {
  next(): string;
}
