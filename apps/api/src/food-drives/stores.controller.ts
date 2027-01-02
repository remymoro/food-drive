import { BadRequestException, Body, Controller, HttpCode, Inject, Param, Post, Put } from '@nestjs/common';
import type { SignedInAccount } from '@food-drive/identity-application';
import { CurrentAccount, ForAdministrator, ForCenter } from '../access/access.js';
import { hasExactly, readTexts } from '../read-texts.js';
import { CurrentCenter, type SignedInCenter } from './current-center.js';
import { type Actions, FOOD_DRIVE_ACTIONS } from './food-drives.providers.js';

/** Which stores take part, and with which center. */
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

  /** Asks a center for its list. It reads it in the application: nothing is sent outside. */
  @ForAdministrator()
  @Post('centers/:centerId/reminder')
  @HttpCode(204)
  remind(
    @Param('foodDriveId') foodDriveId: string,
    @Param('centerId') centerId: string,
  ): Promise<void> {
    return this.actions.remind.execute({ foodDriveId, centerId });
  }

  /** For a center that stays silent, once the administrator answered for its stores. */
  @ForAdministrator()
  @Post('centers/:centerId/store-list/validate')
  @HttpCode(204)
  validateFor(
    @CurrentAccount() { accountId }: SignedInAccount,
    @Param('foodDriveId') foodDriveId: string,
    @Param('centerId') centerId: string,
  ): Promise<void> {
    return this.actions.validate.execute({ foodDriveId, centerId, validatedBy: accountId });
  }

  @ForAdministrator()
  @Post('stores/:storeId/correction')
  @HttpCode(204)
  correct(
    @CurrentAccount() { accountId }: SignedInAccount,
    @Param('foodDriveId') foodDriveId: string,
    @Param('storeId') storeId: string,
    @Body() body: unknown,
  ): Promise<void> {
    if (!hasExactly(body, 'participates', 'reason') || typeof body.participates !== 'boolean') {
      throw new BadRequestException();
    }
    const { participates, reason } = body;
    return this.actions.correct.execute({
      foodDriveId,
      storeId,
      participates,
      ...readTexts({ reason }, 'reason'),
      correctedBy: accountId,
    });
  }

  /** Another center takes care of the store, for this food drive only. */
  @ForAdministrator()
  @Post('stores/:storeId/reassignment')
  @HttpCode(204)
  reassign(
    @CurrentAccount() { accountId }: SignedInAccount,
    @Param('foodDriveId') foodDriveId: string,
    @Param('storeId') storeId: string,
    @Body() body: unknown,
  ): Promise<void> {
    const { toCenterId } = readTexts(body, 'toCenterId');
    return this.actions.reassign.execute({
      foodDriveId,
      storeId,
      toCenterId,
      reassignedBy: accountId,
    });
  }

  /** A forgotten store comes in after the start. */
  @ForAdministrator()
  @Post('stores/:storeId/addition')
  @HttpCode(204)
  add(
    @CurrentAccount() { accountId }: SignedInAccount,
    @Param('foodDriveId') foodDriveId: string,
    @Param('storeId') storeId: string,
    @Body() body: unknown,
  ): Promise<void> {
    const { reason } = readTexts(body, 'reason');
    return this.actions.add.execute({ foodDriveId, storeId, reason, addedBy: accountId });
  }

  /** A store leaves after the start, as long as nothing was weighed for it. */
  @ForAdministrator()
  @Post('stores/:storeId/removal')
  @HttpCode(204)
  remove(
    @CurrentAccount() { accountId }: SignedInAccount,
    @Param('foodDriveId') foodDriveId: string,
    @Param('storeId') storeId: string,
    @Body() body: unknown,
  ): Promise<void> {
    const { reason } = readTexts(body, 'reason');
    return this.actions.remove.execute({ foodDriveId, storeId, reason, removedBy: accountId });
  }
}
