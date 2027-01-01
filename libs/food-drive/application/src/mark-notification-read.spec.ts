import { FixedClock } from '@food-drive/shared-application/testing';
import { describe, expect, it } from 'vitest';
import { MarkNotificationRead } from './index.js';
import { InMemoryNotificationRepository } from './testing/index.js';

async function setup() {
  const notifications = new InMemoryNotificationRepository();
  await notifications.add({
    centerId: 'center-1',
    type: 'food-drive-started',
    foodDriveId: 'drive-2027',
    at: '2027-02-05T08:00:00.000Z',
  });
  const mark = (centerId: string, notificationId: string, now = '2027-02-05T09:00:00Z') =>
    new MarkNotificationRead(notifications, new FixedClock(now)).execute({
      notificationId,
      centerId,
    });
  return { notifications, mark };
}

describe('MarkNotificationRead', () => {
  it('keeps when a center read it for the first time', async () => {
    const { notifications, mark } = await setup();
    expect(notifications.readAt('1')).toBeUndefined();

    await mark('center-1', '1');
    await mark('center-1', '1', '2027-02-06T09:00:00Z');

    expect(notifications.readAt('1')).toBe('2027-02-05T09:00:00.000Z');
  });

  it.each([
    ['the one of another center', 'center-2', '1'],
    ['an unknown one', 'center-1', '2'],
  ])('does not find %s', async (_, centerId, id) => {
    const { notifications, mark } = await setup();

    await expect(mark(centerId, id)).rejects.toMatchObject({ code: 'notification-not-found' });
    expect(notifications.readAt('1')).toBeUndefined();
  });
});
