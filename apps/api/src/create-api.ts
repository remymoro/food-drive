import 'reflect-metadata';
import type { DynamicModule, LoggerService, LogLevel, Type } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { Database } from '@food-drive/shared-infrastructure';
import { AdministratorLogInterceptor } from './access/administrator-log.interceptor.js';
import { ClosedByDefaultGuard } from './access/closed-by-default.guard.js';
import { DATABASE, DatabaseShutdown } from './database.js';
import { CentersController } from './directory/centers.controller.js';
import { directoryProviders } from './directory/directory.providers.js';
import { StoresOfTheDirectoryController } from './directory/stores-of-the-directory.controller.js';
import { ErrorFilter } from './errors/error.filter.js';
import { FoodDriveActionsController } from './food-drives/food-drive-actions.controller.js';
import { FoodDriveSetupController } from './food-drives/food-drive-setup.controller.js';
import { FoodDrivesController } from './food-drives/food-drives.controller.js';
import { foodDrivesProviders } from './food-drives/food-drives.providers.js';
import { StoresController } from './food-drives/stores.controller.js';
import { NotificationsController } from './food-drives/notifications.controller.js';
import { WeighingsController } from './food-drives/weighings.controller.js';
import { HealthController } from './health.controller.js';
import { protect } from './protection.js';
import { SessionController } from './session/session.controller.js';
import { sessionProviders } from './session/session.providers.js';

export interface ApiOptions {
  database: Database;
  /** The address of our own pages, as browsers show it. */
  publicOrigin: string;
  /** How many proxies of ours stand in front: 0 when browsers talk to the API directly. */
  trustedProxyHops?: number;
  /** Controllers added to those of the API. */
  controllers?: Type[];
  logger?: LoggerService | LogLevel[];
}

class ApiModule {}

/** The whole API, ready to listen. The tests and the program start the same one. */
export async function createApi({
  database,
  publicOrigin,
  trustedProxyHops = 0,
  controllers = [],
  logger = ['error', 'warn', 'log'],
}: ApiOptions): Promise<NestExpressApplication> {
  const root: DynamicModule = {
    module: ApiModule,
    controllers: [
      HealthController,
      SessionController,
      FoodDrivesController,
      FoodDriveActionsController,
      NotificationsController,
      WeighingsController,
      StoresController,
      FoodDriveSetupController,
      CentersController,
      StoresOfTheDirectoryController,
      ...controllers,
    ],
    providers: [
      { provide: DATABASE, useValue: database },
      { provide: APP_FILTER, useClass: ErrorFilter },
      { provide: APP_GUARD, useClass: ClosedByDefaultGuard },
      { provide: APP_INTERCEPTOR, useClass: AdministratorLogInterceptor },
      DatabaseShutdown,
      ...sessionProviders,
      ...foodDrivesProviders,
      ...directoryProviders,
    ],
  };
  // No global prefix: outside of it, Express would answer with its own error page.
  const api = await NestFactory.create<NestExpressApplication>(root, {
    logger,
    bodyParser: false,
  });
  // Only our own proxies are believed when they say where a request comes from.
  api.set('trust proxy', trustedProxyHops);
  protect(api, publicOrigin);
  return api;
}
