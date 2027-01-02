import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import type { StoreSnapshot } from '@food-drive/directory-domain';
import { ForAdministrator } from '../access/access.js';
import { isText } from '../read-texts.js';
import { DIRECTORY_ACTIONS, type DirectoryActions } from './directory.providers.js';
import { readDetails } from './read-details.js';

/** The stores as the administrator keeps them, with their contacts. */
@Controller('api/directory/stores')
export class StoresOfTheDirectoryController {
  constructor(@Inject(DIRECTORY_ACTIONS) private readonly actions: DirectoryActions) {}

  @ForAdministrator()
  @Get()
  list(): Promise<StoreSnapshot[]> {
    return this.actions.listStores.execute();
  }

  @ForAdministrator()
  @Post()
  async create(@Body() body: unknown): Promise<{ id: string }> {
    const { centerId, ...details } = Object(body) as Record<string, unknown>;
    if (!isText(centerId)) {
      throw new BadRequestException();
    }
    const id = await this.actions.createStore.execute({ centerId, ...readDetails(details) });
    return { id };
  }

  /** The center is not one of the details: a store does not move by being corrected. */
  @ForAdministrator()
  @Put(':storeId')
  @HttpCode(204)
  edit(@Param('storeId') storeId: string, @Body() body: unknown): Promise<void> {
    return this.actions.editStore.execute({ storeId, ...readDetails(body) });
  }
}
