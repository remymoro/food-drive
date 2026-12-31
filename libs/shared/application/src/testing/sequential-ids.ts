import type { IdGenerator } from '../id-generator.js';

/** Predictable ids: drive-1, drive-2… */
export class SequentialIds implements IdGenerator {
  #last = 0;

  constructor(private readonly prefix: string) {}

  next(): string {
    this.#last += 1;
    return `${this.prefix}-${this.#last}`;
  }
}
