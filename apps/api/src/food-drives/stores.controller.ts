import { BadRequestException, Body, Controller, HttpCode, Inject, Param, Post, Put } from '@nestjs/common';
import { ForCenter } from '../access/access.js';
import { hasExactly } from '../read-texts.js';
import { CurrentCenter, type SignedInCenter } from './current-center.js';
import { type Actions, FOOD_DRIVE_ACTIONS } from './food-drives.providers.js';

/** Which stores take part, settled before the start. */
@Controller('api/food-drives/:foodDriveId')
export class StoresController {
  constructor(@Inject(FOOD_DRIVE_ACTIONS) private readonly actions: Actions) {}

  @ForCenter()
  @Put('stores/:storeId/participation')
  @HttpCode(204)
  answer(
    @CurrentCenter() { centerId, accountId }: SignedInCenter,
    @Param('foodDriveId') foodDriveId: string,
    @Param('storeId') storeId: string,
    @Body() body: unknown,
  ): Promise<void> {
    if (!hasExactly(body, 'participates') || typeof body.participates !== 'boolean') {
      throw new BadRequestException();
    }
    const { participates } = body;
    return this.actions.declare.execute({
      foodDriveId,
      centerId,
      storeId,
      participates,
      declaredBy: accountId,
    });
  }

  @ForCenter()
  @Post('store-list/validate')
  @HttpCode(204)
  validate(
    @CurrentCenter() { centerId, accountId }: SignedInCenter,
    @Param('foodDriveId') foodDriveId: string,
    @Body() body: unknown = {},
  ): Promise<void> {
    if (!hasExactly(body)) {
      throw new BadRequestException();
    }
    return this.actions.validate.execute({ foodDriveId, centerId, validatedBy: accountId });
  }
}
