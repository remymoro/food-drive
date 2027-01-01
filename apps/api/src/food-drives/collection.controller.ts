import { Body, Controller, HttpCode, Inject, Param, Post } from '@nestjs/common';
import type { SignedInAccount } from '@food-drive/identity-application';
import { CurrentAccount, ForAdministrator } from '../access/access.js';
import { readTexts } from '../read-texts.js';
import { type Actions, FOOD_DRIVE_ACTIONS } from './food-drives.providers.js';

/** What the administrator does during a food drive. The rules are in the use cases. */
@Controller('api/food-drives/:foodDriveId')
export class CollectionController {
  constructor(@Inject(FOOD_DRIVE_ACTIONS) private readonly actions: Actions) {}

  @ForAdministrator()
  @Post('start')
  @HttpCode(204)
  start(@Param('foodDriveId') foodDriveId: string): Promise<void> {
    return this.actions.start.execute(foodDriveId);
  }

  @ForAdministrator()
  @Post('centers/:centerId/force-completion')
  @HttpCode(204)
  forceCompletion(
    @CurrentAccount() { accountId }: SignedInAccount,
    @Param('foodDriveId') foodDriveId: string,
    @Param('centerId') centerId: string,
  ): Promise<void> {
    return this.actions.force.execute({ foodDriveId, centerId, forcedBy: accountId });
  }

  @ForAdministrator()
  @Post('approve-closure')
  @HttpCode(204)
  approveClosure(
    @CurrentAccount() { accountId }: SignedInAccount,
    @Param('foodDriveId') foodDriveId: string,
  ): Promise<void> {
    return this.actions.approve.execute({ foodDriveId, approvedBy: accountId });
  }

  @ForAdministrator()
  @Post('reopen')
  @HttpCode(204)
  reopen(
    @CurrentAccount() { accountId }: SignedInAccount,
    @Param('foodDriveId') foodDriveId: string,
    @Body() body: unknown,
  ): Promise<void> {
    const { reason } = readTexts(body, 'reason');
    return this.actions.reopen.execute({ foodDriveId, reason, reopenedBy: accountId });
  }

  @ForAdministrator()
  @Post('centers/:centerId/reopen')
  @HttpCode(204)
  reopenCenter(
    @CurrentAccount() { accountId }: SignedInAccount,
    @Param('foodDriveId') foodDriveId: string,
    @Param('centerId') centerId: string,
    @Body() body: unknown,
  ): Promise<void> {
    const { reason } = readTexts(body, 'reason');
    return this.actions.reopenCenter.execute({
      foodDriveId,
      centerId,
      reason,
      reopenedBy: accountId,
    });
  }
}
