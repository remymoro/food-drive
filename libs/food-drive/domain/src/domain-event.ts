import type { CenterCompleted, CenterReopened } from './center-events.js';
import type { FoodDriveStarted } from './food-drive-started.js';

export type DomainEvent = FoodDriveStarted | CenterCompleted | CenterReopened;
