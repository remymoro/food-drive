import type { DomainEvent } from '@food-drive/food-drive-domain';
import type { EventPublisher } from '../event-publisher.js';

type EventOf<Type extends DomainEvent['type']> = Extract<DomainEvent, { type: Type }>;

interface Listener<Event> {
  handle(event: Event): Promise<void>;
}

/** Hands each event to the listeners of its type, one after the other. */
export class InMemoryEventBus implements EventPublisher {
  readonly #listeners: { type: string; listener: Listener<never> }[] = [];
  readonly #published: DomainEvent[] = [];

  subscribe<Type extends DomainEvent['type']>(type: Type, listener: Listener<EventOf<Type>>): void {
    this.#listeners.push({ type, listener });
  }

  async publish(event: DomainEvent): Promise<void> {
    this.#published.push(event);
    for (const { type, listener } of this.#listeners) {
      if (type === event.type) {
        await listener.handle(event as never);
      }
    }
  }

  /** For assertions only. */
  published(): DomainEvent[] {
    return this.#published;
  }
}
