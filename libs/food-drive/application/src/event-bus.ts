import type { DomainEvent } from '@food-drive/food-drive-domain';
import type { EventPublisher } from './ports/event-publisher.js';

type EventOf<Type extends DomainEvent['type']> = Extract<DomainEvent, { type: Type }>;

interface Listener<Event> {
  handle(event: Event): Promise<void>;
}

/** Hands each event to the listeners of its type, one after the other. */
export class EventBus implements EventPublisher {
  readonly #listeners: { type: string; listener: Listener<never> }[] = [];

  subscribe<Type extends DomainEvent['type']>(type: Type, listener: Listener<EventOf<Type>>): void {
    this.#listeners.push({ type, listener });
  }

  async publish(event: DomainEvent): Promise<void> {
    for (const { type, listener } of this.#listeners) {
      if (type === event.type) {
        await listener.handle(event as never);
      }
    }
  }
}
