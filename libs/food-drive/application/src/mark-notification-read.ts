import type { Clock } from '@food-drive/shared-application';
import { DomainError } from '@food-drive/shared-domain';
import type { NotificationRepository } from './ports/notification.repository.js';

export interface MarkNotificationReadCommand {
  notificationId: string;
  /** The center of the session: it only marks its own. */
  centerId: string;
}

/** For the whole center: everybody there shares one account. */
export class MarkNotificationRead {
  constructor(
    private readonly notifications: NotificationRepository,
    private readonly clock: Clock,
  ) {}

  async execute({ notificationId, centerId }: MarkNotificationReadCommand): Promise<void> {
    const at = this.clock.now();
    if (!(await this.notifications.markRead({ id: notificationId, centerId, at }))) {
      // The same answer for the notification of another center: it does not exist for this one.
      throw new DomainError(
        'notification-not-found',
        `There is no notification "${notificationId}".`,
      );
    }
  }
}
