import type { Provider } from '@nestjs/common';
import { PrismaFoodDriveReader } from '@food-drive/food-drive-infrastructure';
import type { Database } from '@food-drive/shared-infrastructure';
import { DATABASE } from '../database.js';

export const FOOD_DRIVE_READER = Symbol('FoodDriveReader');

export const foodDrivesProviders: Provider[] = [
  {
    provide: FOOD_DRIVE_READER,
    inject: [DATABASE],
    useFactory: (database: Database) => new PrismaFoodDriveReader(database),
  },
];
