import { Signature, StoreParticipation } from '@food-drive/food-drive-domain';
import { describe, expect, it } from 'vitest';
import { NotifyCentersOfStart, StartFoodDrive } from '../index.js';
import { InMemoryEventBus, InMemoryNotificationRepository, surveySetup } from '../testing/index.js';

const FIRST_DAY = '2027-02-05T08:00:00Z';

async function setup({ participating }: { participating: boolean }) {
  const {
    transaction,
    foodDrives,
    participations,
    directory,
    catalogs,
    clock,
  } = await surveySetup({ now: FIRST_DAY });
  if (participating) {
    const store = StoreParticipation.open({
      foodDriveId: 'drive-2027',
      storeId: 'store-1',
      managingCenterId: 'center-1',
    });
    store.answer(true, Signature.create('manager-1', new Date('2027-01-12T10:00:00Z')));
    await participations.save(store);
  }
  const notifications = new InMemoryNotificationRepository();
  const events = new InMemoryEventBus();
  events.subscribe('food-drive-started', new NotifyCentersOfStart(directory, notifications));
  const start = new StartFoodDrive(
    transaction,
    foodDrives,
    participations,
    catalogs,
    directory,
    clock,
    events,
  );
  return { start, events, notifications };
}

describe('when a food drive starts', () => {
  it('publishes that it started', async () => {
    const { start, events } = await setup({ participating: true });

    await start.execute('drive-2027');

    expect(events.published()).toEqual([
      { type: 'food-drive-started', foodDriveId: 'drive-2027', at: '2027-02-05T08:00:00.000Z' },
    ]);
  });

  it('notifies every active center, even one without any participating store', async () => {
    const { start, notifications } = await setup({ participating: true });

    await start.execute('drive-2027');

    expect(notifications.all()).toEqual(
      ['center-1', 'center-2', 'center-3'].map((centerId) => ({
        centerId,
        type: 'food-drive-started',
        foodDriveId: 'drive-2027',
        at: '2027-02-05T08:00:00.000Z',
      })),
    );
  });

  it('says nothing when the start is refused', async () => {
    const { start, events, notifications } = await setup({ participating: false });

    await expect(start.execute('drive-2027')).rejects.toMatchObject({
      code: 'food-drive-without-store',
    });
    expect(events.published()).toEqual([]);
    expect(notifications.all()).toEqual([]);
  });
});
