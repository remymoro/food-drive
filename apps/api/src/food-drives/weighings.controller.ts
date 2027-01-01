import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  Inject,
  Param,
  Post,
  Put,
} from '@nestjs/common';
import type { Viewer } from '@food-drive/food-drive-application';
import type { SignedInAccount } from '@food-drive/identity-application';
import { CurrentAccount, ForCenter, SignedIn } from '../access/access.js';
import { isId } from '../id.js';
import { readTexts } from '../read-texts.js';
import { CurrentCenter, type SignedInCenter } from './current-center.js';
import { CurrentViewer } from './current-viewer.js';
import { type Actions, FOOD_DRIVE_ACTIONS } from './food-drives.providers.js';
import { readLines } from './read-weighing.js';

/** What a center does during a food drive. It acts for itself: no request names a center. */
@Controller('api')
export class WeighingsController {
  constructor(@Inject(FOOD_DRIVE_ACTIONS) private readonly actions: Actions) {}

  /** The screen chooses the id, so it can send the same weighing again after a lost answer. */
  @ForCenter()
  @Put('food-drives/:foodDriveId/stores/:storeId/weighings/:weighingId')
  async record(
    @CurrentCenter() { centerId, accountId }: SignedInCenter,
    @Param('foodDriveId') foodDriveId: string,
    @Param('storeId') storeId: string,
    @Param('weighingId') weighingId: string,
    @Body() body: unknown,
  ): Promise<{ number: number }> {
    if (!isId(weighingId)) {
      throw new BadRequestException();
    }
    const { number } = await this.actions.record.execute({
      weighingId,
      foodDriveId,
      centerId,
      storeId,
      lines: readLines(body),
      recordedBy: accountId,
    });
    return { number };
  }

  @SignedIn()
  @Post('weighings/:weighingId/cancel')
  @HttpCode(204)
  cancel(
    @CurrentViewer() actor: Viewer,
    @CurrentAccount() { accountId }: SignedInAccount,
    @Param('weighingId') weighingId: string,
    @Body() body: unknown,
  ): Promise<void> {
    const { reason } = readTexts(body, 'reason');
    return this.actions.cancel.execute({ weighingId, reason, actor, cancelledBy: accountId });
  }

  /** The reason is only needed by a center that weighed nothing: the rules ask for it. */
  @ForCenter()
  @Post('food-drives/:foodDriveId/complete')
  @HttpCode(204)
  complete(
    @CurrentCenter() { centerId, accountId }: SignedInCenter,
    @Param('foodDriveId') foodDriveId: string,
    @Body() body: object = {},
  ): Promise<void> {
    const reason = Object.keys(body).length === 0 ? {} : readTexts(body, 'reason');
    return this.actions.complete.execute({
      foodDriveId,
      centerId,
      ...reason,
      completedBy: accountId,
    });
  }
}
