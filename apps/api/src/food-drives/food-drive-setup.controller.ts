import { Body, Controller, HttpCode, Inject, Param, Post, Put } from '@nestjs/common';
import { CreateFoodDrive, EditFoodDrive } from '@food-drive/food-drive-application';
import { ForAdministrator } from '../access/access.js';
import { readTexts } from '../read-texts.js';

/** How the administrator prepares a food drive, before it starts. */
@Controller('api/food-drives')
export class FoodDriveSetupController {
  constructor(
    @Inject(CreateFoodDrive) private readonly createFoodDrive: CreateFoodDrive,
    @Inject(EditFoodDrive) private readonly editFoodDrive: EditFoodDrive,
  ) {}

  @ForAdministrator()
  @Post()
  async create(@Body() body: unknown): Promise<{ id: string }> {
    const id = await this.createFoodDrive.execute(readTexts(body, 'name', 'startDay', 'endDay'));
    return { id };
  }

  @ForAdministrator()
  @Put(':foodDriveId')
  @HttpCode(204)
  edit(@Param('foodDriveId') foodDriveId: string, @Body() body: unknown): Promise<void> {
    const fields = readTexts(body, 'name', 'startDay', 'endDay');
    return this.editFoodDrive.execute({ foodDriveId, ...fields });
  }
}
