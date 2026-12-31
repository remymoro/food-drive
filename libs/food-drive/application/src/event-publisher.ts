import type { FoodDriveStarted } from '@food-drive/food-drive-domain';

/** Port: tells whoever listens that something happened. */
export interface EventPublisher {
  publish(event: FoodDriveStarted): Promise<void>;
}
