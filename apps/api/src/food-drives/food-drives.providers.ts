import type { Provider } from '@nestjs/common';
import { wireApplication } from '@food-drive/food-drive-application';
import { PrismaFoodDriveReader, prismaAdapters } from '@food-drive/food-drive-infrastructure';
import { type Database, RandomIds, SystemClock } from '@food-drive/shared-infrastructure';
import { DATABASE } from '../database.js';

export const FOOD_DRIVE_READER = Symbol('FoodDriveReader');

/** Everything that can be done on a food drive. */
export const FOOD_DRIVE_ACTIONS = Symbol('FoodDriveActions');
export type Actions = ReturnType<typeof wireApplication>;

export const foodDrivesProviders: Provider[] = [
  {
    provide: FOOD_DRIVE_READER,
    inject: [DATABASE],
    useFactory: (database: Database) => new PrismaFoodDriveReader(database),
  },
  {
    provide: FOOD_DRIVE_ACTIONS,
    inject: [DATABASE],
    useFactory: (database: Database) =>
      wireApplication(prismaAdapters(database, new RandomIds(), new SystemClock())),
  },
];
