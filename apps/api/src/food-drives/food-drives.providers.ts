import type { Provider } from '@nestjs/common';
import {
  ApproveClosure,
  CreateFoodDrive,
  EditFoodDrive,
  EventBus,
  ForceCenterCompletion,
  ListPendingCenters,
  NotifyCentersOfStart,
  RequestClosure,
  StartFoodDrive,
} from '@food-drive/food-drive-application';
import {
  PrismaCenterProgressRepository,
  PrismaDirectory,
  PrismaFoodDriveReader,
  PrismaFoodDriveRepository,
  PrismaFoodDriveTransaction,
  PrismaNotificationRepository,
  PrismaStoreListValidationRepository,
  PrismaStoreParticipationRepository,
} from '@food-drive/food-drive-infrastructure';
import { type Database, RandomIds, SystemClock } from '@food-drive/shared-infrastructure';
import { DATABASE } from '../database.js';

export const FOOD_DRIVE_READER = Symbol('FoodDriveReader');

const clock = new SystemClock();

/** Who listens to what. A listener only writes in the database, inside the action. */
function eventsOn(database: Database): EventBus {
  const events = new EventBus();
  events.subscribe(
    'food-drive-started',
    new NotifyCentersOfStart(
      new PrismaDirectory(database),
      new PrismaNotificationRepository(database),
    ),
  );
  events.subscribe(
    'center-completed',
    new RequestClosure(
      new PrismaFoodDriveRepository(database),
      new PrismaStoreParticipationRepository(database),
      new PrismaCenterProgressRepository(database),
    ),
  );
  return events;
}

export const foodDrivesProviders: Provider[] = [
  {
    provide: FOOD_DRIVE_READER,
    inject: [DATABASE],
    useFactory: (database: Database) => new PrismaFoodDriveReader(database),
  },
  {
    provide: CreateFoodDrive,
    inject: [DATABASE],
    useFactory: (database: Database) =>
      new CreateFoodDrive(new PrismaFoodDriveRepository(database), new RandomIds(), clock),
  },
  {
    provide: EditFoodDrive,
    inject: [DATABASE],
    useFactory: (database: Database) =>
      new EditFoodDrive(
        new PrismaFoodDriveTransaction(database),
        new PrismaFoodDriveRepository(database),
        clock,
      ),
  },
  {
    provide: ListPendingCenters,
    inject: [DATABASE],
    useFactory: (database: Database) =>
      new ListPendingCenters(
        new PrismaFoodDriveRepository(database),
        new PrismaStoreListValidationRepository(database),
        new PrismaDirectory(database),
      ),
  },
  {
    provide: StartFoodDrive,
    inject: [DATABASE],
    useFactory: (database: Database) =>
      new StartFoodDrive(
        new PrismaFoodDriveTransaction(database),
        new PrismaFoodDriveRepository(database),
        new PrismaStoreParticipationRepository(database),
        clock,
        eventsOn(database),
      ),
  },
  {
    provide: ForceCenterCompletion,
    inject: [DATABASE],
    useFactory: (database: Database) =>
      new ForceCenterCompletion(
        new PrismaFoodDriveTransaction(database),
        new PrismaFoodDriveRepository(database),
        new PrismaStoreParticipationRepository(database),
        new PrismaCenterProgressRepository(database),
        new PrismaDirectory(database),
        clock,
        eventsOn(database),
      ),
  },
  {
    provide: ApproveClosure,
    inject: [DATABASE],
    useFactory: (database: Database) =>
      new ApproveClosure(
        new PrismaFoodDriveTransaction(database),
        new PrismaFoodDriveRepository(database),
        new PrismaStoreParticipationRepository(database),
        new PrismaCenterProgressRepository(database),
        clock,
      ),
  },
];
