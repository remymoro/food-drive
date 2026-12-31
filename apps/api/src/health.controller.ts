import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import { type Database, isReachable } from '@food-drive/shared-infrastructure';
import { DATABASE } from './database.js';

/** Tells the server that runs the API whether it works, database included. */
@Controller('api/health')
export class HealthController {
  constructor(@Inject(DATABASE) private readonly database: Database) {}

  @Get()
  async read(): Promise<{ status: 'ok' }> {
    if (!(await isReachable(this.database))) {
      throw new ServiceUnavailableException();
    }
    return { status: 'ok' };
  }
}
