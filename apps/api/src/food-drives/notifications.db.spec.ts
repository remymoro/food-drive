import { describe, expect, it } from 'vitest';
import { NOTIFICATION_OF, useTwoCenters } from '../testing/two-centers.js';

const { send } = useTwoCenters();
const ofNorth = {
  id: String(NOTIFICATION_OF.north),
  type: 'food-drive-started',
  foodDriveId: 'drive',
  foodDriveName: 'Drive',
  at: '2027-02-06T10:00:00.000Z',
};

describe('the notifications', () => {
  it('are read by the center that they are for', async () => {
    expect(await send('north', 'GET', '/api/notifications')).toEqual([
      200,
      JSON.stringify([ofNorth]),
    ]);
  });

  it('are marked as read by one center, and not for the other', async () => {
    const read = async (login: 'north' | 'south') => {
      const [, text] = await send(login, 'GET', '/api/notifications');
      return (JSON.parse(text) as { readAt?: string }[]).map(({ readAt }) => readAt);
    };

    const path = `/api/notifications/${NOTIFICATION_OF.north}/read`;
    expect(await send('north', 'POST', path)).toEqual([204, '']);
    const [first] = await read('north');
    expect(await send('north', 'POST', path)).toEqual([204, '']);

    expect(first).toEqual(expect.any(String));
    expect(await read('north')).toEqual([first]);
    expect(await read('south')).toEqual([undefined]);
  });
});
