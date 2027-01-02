import type { Provider } from '@nestjs/common';
import { wireDirectory } from '@food-drive/directory-application';
import { prismaDirectoryAdapters } from '@food-drive/directory-infrastructure';
import { type Database, RandomIds } from '@food-drive/shared-infrastructure';
import { DATABASE } from '../database.js';

/** Everything that can be done in the directory. */
export const DIRECTORY_ACTIONS = Symbol('DirectoryActions');
export type DirectoryActions = ReturnType<typeof wireDirectory>;

export const directoryProviders: Provider[] = [
  {
    provide: DIRECTORY_ACTIONS,
    inject: [DATABASE],
    useFactory: (database: Database) =>
      wireDirectory(prismaDirectoryAdapters(database, new RandomIds())),
  },
];
