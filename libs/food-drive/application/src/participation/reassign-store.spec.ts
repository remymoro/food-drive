import { describe, expect, it } from 'vitest';
import { DeclareStoreParticipation, ReassignStore } from '../index.js';
import { InMemoryNotificationRepository, surveySetup } from '../testing/index.js';

const command = {
  foodDriveId: 'drive-2027',
  storeId: 'store-1',
  toCenterId: 'center-3',
  reassignedBy: 'admin-1',
};
const answer = { foodDriveId: 'drive-2027', storeId: 'store-1', participates: true };

async function setup(options?: Parameters<typeof surveySetup>[0]) {
  const { transaction, foodDrives, participations, validations, directory, clock } = await surveySetup(options);
  const notifications = new InMemoryNotificationRepository();
  return {
    participations,
    directory,
    notifications,
    reassign: new ReassignStore(
      transaction,
      foodDrives,
      participations,
      validations,
      notifications,
      directory,
      clock,
    ),
    declare: new DeclareStoreParticipation(transaction, foodDrives, participations, validations, directory, clock),
  };
}

describe('ReassignStore', () => {
  it('gives the store to another center and keeps its answer', async () => {
    const { participations, reassign, declare } = await setup();
    await declare.execute({ ...answer, centerId: 'center-1', declaredBy: 'manager-1' });

    await reassign.execute(command);

    const store = await participations.find('drive-2027', 'store-1');
    expect(store?.managingCenterId).toBe('center-3');
    expect(store?.status).toBe('participates');
    expect(store?.toSnapshot().history.at(-1)).toEqual({
      type: 'reassigned',
      fromCenterId: 'center-1',
      toCenterId: 'center-3',
      by: 'admin-1',
      at: '2027-01-12T10:00:00.000Z',
    });
  });

  it('lets the new center answer for a silent store, and no longer the old one', async () => {
    const { participations, reassign, declare } = await setup();
    await reassign.execute(command);

    await expect(
      declare.execute({ ...answer, centerId: 'center-1', declaredBy: 'manager-1' }),
    ).rejects.toMatchObject({ code: 'store-managed-by-another-center' });
    await declare.execute({ ...answer, centerId: 'center-3', declaredBy: 'manager-3' });

    expect((await participations.find('drive-2027', 'store-1'))?.status).toBe('participates');
  });

  it('tells both centers, each time', async () => {
    const { notifications, reassign } = await setup();
    const about = {
      foodDriveId: 'drive-2027',
      storeId: 'store-1',
      at: '2027-01-12T10:00:00.000Z',
    };

    await reassign.execute(command);
    await reassign.execute({ ...command, toCenterId: 'center-1' });
    await reassign.execute({ ...command, toCenterId: 'center-1' });

    expect(notifications.all()).toEqual([
      { ...about, type: 'store-received', centerId: 'center-3' },
      { ...about, type: 'store-handed-over', centerId: 'center-1' },
      { ...about, type: 'store-received', centerId: 'center-1' },
      { ...about, type: 'store-handed-over', centerId: 'center-3' },
    ]);
  });

  it('keeps nothing when the center does not change, so the store can still move', async () => {
    const { participations, directory, reassign, declare } = await setup();

    await reassign.execute({ ...command, toCenterId: 'center-1' });
    expect(participations.all()).toEqual([]);

    directory.attach('store-1', 'center-2');
    await declare.execute({ ...answer, centerId: 'center-2', declaredBy: 'manager-2' });
    expect(participations.all()).toMatchObject([{ managingCenterId: 'center-2' }]);
  });

  it('does not move the store in the directory', async () => {
    const { directory, reassign } = await setup();

    await reassign.execute(command);

    expect(await directory.centerOfStore('store-1')).toBe('center-1');
  });

  it.each([
    ['an inactive or unknown center', { toCenterId: 'unknown' }, 'center-not-found'],
    ['an unknown store', { storeId: 'unknown' }, 'store-not-found'],
    ['an unknown food drive', { foodDriveId: 'unknown' }, 'food-drive-not-found'],
  ])('refuses %s', async (_, change, code) => {
    const { participations, reassign } = await setup();

    await expect(reassign.execute({ ...command, ...change })).rejects.toMatchObject({ code });
    expect(participations.all()).toEqual([]);
  });

  it('is only possible during the preparation', async () => {
    const { reassign } = await setup({ status: 'running' });

    await expect(reassign.execute(command)).rejects.toMatchObject({
      code: 'food-drive-not-in-preparation',
    });
  });
});
