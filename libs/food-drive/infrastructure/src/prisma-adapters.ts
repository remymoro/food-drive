import type { Adapters } from '@food-drive/food-drive-application';
import type { Clock, IdGenerator } from '@food-drive/shared-application';
import type { Database } from '@food-drive/shared-infrastructure';
import { PrismaCenterProgressRepository } from './prisma-center-progress.repository.js';
import { PrismaDirectory } from './prisma-directory.js';
import { PrismaFoodDriveCatalogRepository } from './prisma-food-drive-catalog.repository.js';
import { PrismaFoodDriveTransaction } from './prisma-food-drive-transaction.js';
import { PrismaFoodDriveRepository } from './prisma-food-drive.repository.js';
import { PrismaNotificationRepository } from './prisma-notification.repository.js';
import { PrismaStoreListValidationRepository } from './prisma-store-list-validation.repository.js';
import { PrismaStoreParticipationRepository } from './prisma-store-participation.repository.js';
import { PrismaWeighingRepository } from './prisma-weighing.repository.js';

/** Everything that the food drive keeps, in PostgreSQL. */
export function prismaAdapters(database: Database, ids: IdGenerator, clock: Clock): Adapters {
  return {
    transaction: new PrismaFoodDriveTransaction(database),
    drives: new PrismaFoodDriveRepository(database),
    stores: new PrismaStoreParticipationRepository(database),
    lists: new PrismaStoreListValidationRepository(database),
    catalogs: new PrismaFoodDriveCatalogRepository(database),
    weighings: new PrismaWeighingRepository(database),
    progresses: new PrismaCenterProgressRepository(database),
    notifications: new PrismaNotificationRepository(database),
    directory: new PrismaDirectory(database),
    ids,
    clock,
  };
}
