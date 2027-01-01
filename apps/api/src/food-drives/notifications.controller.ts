import { Controller, Get, Inject } from '@nestjs/common';
import type { FoodDriveReader, NotificationView } from '@food-drive/food-drive-application';
import { ForCenter } from '../access/access.js';
import { CurrentCenter, type SignedInCenter } from './current-center.js';
import { FOOD_DRIVE_READER } from './food-drives.providers.js';

/** What a center was told. No request names a center: each one only finds its own. */
@Controller('api/notifications')
export class NotificationsController {
  constructor(@Inject(FOOD_DRIVE_READER) private readonly reader: FoodDriveReader) {}

  @ForCenter()
  @Get()
  notifications(@CurrentCenter() { centerId }: SignedInCenter): Promise<NotificationView[]> {
    return this.reader.notifications(centerId);
  }
}
