import type { FoodDriveStarted } from '@food-drive/food-drive-domain';
import type { EventPublisher } from '../event-publisher.js';

interface Listener {
  handle(event: FoodDriveStarted): Promise<void>;
}

/** Hands each event to its listeners, one after the other. */
export class InMemoryEventBus implements EventPublisher {
  readonly #listeners: Listener[] = [];
  readonly #published: FoodDriveStarted[] = [];

  subscribe(listener: Listener): void {
    this.#listeners.push(listener);
  }

  async publish(event: FoodDriveStarted): Promise<void> {
    this.#published.push(event);
    for (const listener of this.#listeners) {
      await listener.handle(event);
    }
  }

  /** For assertions only. */
  published(): FoodDriveStarted[] {
    return this.#published;
  }
}
