import type { FoodDriveTransaction } from '../ports/food-drive-transaction.js';

/** One action at a time. It undoes nothing: only the real database can. */
export class InMemoryFoodDriveTransaction implements FoodDriveTransaction {
  readonly #last = new Map<string, Promise<unknown>>();

  run<Result>(foodDriveId: string, work: () => Promise<Result>): Promise<Result> {
    const previous = this.#last.get(foodDriveId) ?? Promise.resolve();
    // A failed action does not stop the next one.
    const current = previous.then(work, work);
    this.#last.set(foodDriveId, current);
    return current;
  }
}
