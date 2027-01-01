import type { DomainEvent } from '@food-drive/food-drive-domain';
import { EventBus } from '../event-bus.js';

/** The bus of the application, which also remembers what went through it. */
export class InMemoryEventBus extends EventBus {
  readonly #published: DomainEvent[] = [];

  override async publish(event: DomainEvent): Promise<void> {
    this.#published.push(event);
    await super.publish(event);
  }

  /** For assertions only. */
  published(): DomainEvent[] {
    return this.#published;
  }
}
