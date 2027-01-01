import { Body, Controller, HttpCode, Inject, Param, Post, Put } from '@nestjs/common';
import { ForAdministrator } from '../access/access.js';
import { readTexts } from '../read-texts.js';
import { type Actions, FOOD_DRIVE_ACTIONS } from './food-drives.providers.js';

/** How the administrator prepares a food drive, before it starts. */
@Controller('api/food-drives')
export class FoodDriveSetupController {
  constructor(@Inject(FOOD_DRIVE_ACTIONS) private readonly actions: Actions) {}

  @ForAdministrator()
  @Post()
  async create(@Body() body: unknown): Promise<{ id: string }> {
    const id = await this.actions.create.execute(readTexts(body, 'name', 'startDay', 'endDay'));
    return { id };
  }

  @ForAdministrator()
  @Put(':foodDriveId')
  @HttpCode(204)
  edit(@Param('foodDriveId') foodDriveId: string, @Body() body: unknown): Promise<void> {
    const fields = readTexts(body, 'name', 'startDay', 'endDay');
    return this.actions.edit.execute({ foodDriveId, ...fields });
  }
}
