import { describe, expect, it } from 'vitest';
import { notificationsSchema } from './index.js';

const started = {
  id: '1',
  type: 'food-drive-started',
  foodDriveId: 'drive',
  foodDriveName: 'Collecte 2027',
  at: '2027-10-01T08:00:00.000Z',
};

describe('a center reads its notifications', () => {
  it('accepts an empty list, unread and read notifications, and future notification types', () => {
    expect(notificationsSchema.parse([])).toEqual([]);
    expect(
      notificationsSchema.parse([
        started,
        { ...started, id: '2', type: 'future-notification', readAt: '2027-10-01T09:30:00Z' },
      ]),
    ).toHaveLength(2);
  });

  it.each([
    { ...started, id: '' },
    { ...started, type: '' },
    { ...started, foodDriveId: '' },
    { ...started, foodDriveName: '' },
    { ...started, at: 'yesterday' },
    { ...started, readAt: 'not-a-date' },
  ])('refuses malformed notification %j', (body) => {
    expect(notificationsSchema.safeParse([body]).success).toBe(false);
  });
});
