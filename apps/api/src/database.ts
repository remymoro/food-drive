import { Inject, type OnApplicationShutdown } from '@nestjs/common';
import type { Database } from '@food-drive/shared-infrastructure';

/** The name under which NestJS hands out the connection. */
export const DATABASE = Symbol('Database');

/** Closes the connection once the last request is answered. */
export class DatabaseShutdown implements OnApplicationShutdown {
  constructor(@Inject(DATABASE) private readonly database: Database) {}

  async onApplicationShutdown(): Promise<void> {
    await this.database.$disconnect();
  }
}
