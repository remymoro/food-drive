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
});
