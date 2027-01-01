import { Controller, Get, HttpCode, Inject, Param, Post } from '@nestjs/common';
import {
  ApproveClosure,
  ForceCenterCompletion,
  ListPendingCenters,
  StartFoodDrive,
} from '@food-drive/food-drive-application';
import type { SignedInAccount } from '@food-drive/identity-application';
import { CurrentAccount, ForAdministrator } from '../access/access.js';

/** What the administrator does to a food drive. The centers only read it. */
@Controller('api/food-drives/:foodDriveId')
export class FoodDriveActionsController {
  constructor(
    @Inject(StartFoodDrive) private readonly startFoodDrive: StartFoodDrive,
    @Inject(ListPendingCenters) private readonly listPendingCenters: ListPendingCenters,
    @Inject(ForceCenterCompletion) private readonly forceCompletion: ForceCenterCompletion,
    @Inject(ApproveClosure) private readonly approveClosure: ApproveClosure,
  ) {}

  @ForAdministrator()
  @Get('pending-centers')
  pendingCenters(@Param('foodDriveId') foodDriveId: string): Promise<string[]> {
    return this.listPendingCenters.execute(foodDriveId);
  }

  @ForAdministrator()
  @Post('start')
  @HttpCode(204)
  start(@Param('foodDriveId') foodDriveId: string): Promise<void> {
    return this.startFoodDrive.execute(foodDriveId);
  }

  @ForAdministrator()
  @Post('centers/:centerId/force-completion')
  @HttpCode(204)
  forceCenterCompletion(
    @CurrentAccount() { accountId }: SignedInAccount,
    @Param('foodDriveId') foodDriveId: string,
    @Param('centerId') centerId: string,
  ): Promise<void> {
    return this.forceCompletion.execute({ foodDriveId, centerId, forcedBy: accountId });
  }

  @ForAdministrator()
  @Post('approve-closure')
  @HttpCode(204)
  approve(
    @CurrentAccount() { accountId }: SignedInAccount,
    @Param('foodDriveId') foodDriveId: string,
  ): Promise<void> {
    return this.approveClosure.execute({ foodDriveId, approvedBy: accountId });
  }
}
