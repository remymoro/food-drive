import type { DomainEvent } from '@food-drive/food-drive-domain';

/**
 * Port: tells whoever listens that something happened. It returns once every listener
 * is done. An action publishes inside its transaction: when a listener fails, the
 * action is undone with it. So a listener only writes in the database.
 */
export interface EventPublisher {
  publish(event: DomainEvent): Promise<void>;
}
