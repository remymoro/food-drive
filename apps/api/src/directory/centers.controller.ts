import { Body, Controller, Get, HttpCode, Inject, Param, Post, Put } from '@nestjs/common';
import type { CenterSnapshot } from '@food-drive/directory-domain';
import { ForAdministrator } from '../access/access.js';
import { DIRECTORY_ACTIONS, type DirectoryActions } from './directory.providers.js';
import { readDetails } from './read-details.js';

/** The centers as the administrator keeps them, with their contacts. */
@Controller('api/directory/centers')
export class CentersController {
  constructor(@Inject(DIRECTORY_ACTIONS) private readonly actions: DirectoryActions) {}

  @ForAdministrator()
  @Get()
  list(): Promise<CenterSnapshot[]> {
    return this.actions.listCenters.execute();
  }

  @ForAdministrator()
  @Post()
  async create(@Body() body: unknown): Promise<{ id: string }> {
    return { id: await this.actions.createCenter.execute(readDetails(body)) };
  }

  @ForAdministrator()
  @Put(':centerId')
  @HttpCode(204)
  edit(@Param('centerId') centerId: string, @Body() body: unknown): Promise<void> {
    return this.actions.editCenter.execute({ centerId, ...readDetails(body) });
  }
}
