import type { CenterCompleted, CenterReopened } from './center-events.js';
import type { FoodDriveStarted } from './food-drive-started.js';
import type { StoreRemoved } from './store-removed.js';

export type DomainEvent = FoodDriveStarted | CenterCompleted | CenterReopened | StoreRemoved;
