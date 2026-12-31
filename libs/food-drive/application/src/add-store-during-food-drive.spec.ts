import { describe, expect, it } from 'vitest';
import { AddStoreDuringFoodDrive, DeclareStoreParticipation } from './index.js';
import { surveySetup } from './testing/index.js';

async function setup(status: 'preparation' | 'running' = 'running') {
  const { foodDrives, participations, directory, clock } = await surveySetup({
    status,
    now: '2027-02-08T09:30:00Z',
  });
  const add = new AddStoreDuringFoodDrive(foodDrives, participations, directory, clock);
  const command = {
    foodDriveId: 'drive-2027',
    storeId: 'store-1',
    reason: 'The store agreed on 8 February',
    addedBy: 'admin-1',
  };
  const added = {
    type: 'added',
    reason: 'The store agreed on 8 February',
    by: 'admin-1',
    at: '2027-02-08T09:30:00.000Z',
  };
  return { foodDrives, participations, directory, clock, add, command, added };
}

describe('AddStoreDuringFoodDrive', () => {
  it('makes a silent store participate, with its center, the date and the reason', async () => {
    const { participations, add, command, added } = await setup();

    await add.execute(command);

    const store = await participations.find('drive-2027', 'store-1');
    expect(store?.status).toBe('participates');
    expect(store?.managingCenterId).toBe('center-1');
    expect(store?.toSnapshot().history).toEqual([added]);
  });

  it('keeps the earlier refusal and the center of a store known to the food drive', async () => {
    const context = await setup('preparation');
    const { foodDrives, participations, directory, clock, command, added } = context;
    await new DeclareStoreParticipation(foodDrives, participations, directory, clock).execute({
      foodDriveId: 'drive-2027',
      centerId: 'center-1',
      storeId: 'store-1',
      participates: false,
      declaredBy: 'manager-1',
    });
    const running = (await surveySetup({ status: 'running' })).foodDrives;
    directory.attach('store-1', 'center-2');

    await new AddStoreDuringFoodDrive(running, participations, directory, clock).execute(command);

    const store = await participations.find('drive-2027', 'store-1');
    expect(store?.status).toBe('participates');
    expect(store?.managingCenterId).toBe('center-1');
    expect(store?.toSnapshot().history).toEqual([
      expect.objectContaining({ type: 'answered', participates: false }),
      added,
    ]);
  });

  it('refuses a store that already participates', async () => {
    const { participations, add, command } = await setup();
    await add.execute(command);

    await expect(add.execute(command)).rejects.toMatchObject({
      code: 'store-already-participating',
    });
    expect((await participations.find('drive-2027', 'store-1'))?.toSnapshot().history).toHaveLength(
      1,
    );
  });

  it('requires a reason', async () => {
    const { participations, add, command } = await setup();

    await expect(add.execute({ ...command, reason: ' ' })).rejects.toMatchObject({
      code: 'reason-required',
    });
    expect(participations.all()).toEqual([]);
  });

  it('is only possible while the food drive is running', async () => {
    const { participations, add, command } = await setup('preparation');

    await expect(add.execute(command)).rejects.toMatchObject({ code: 'food-drive-not-running' });
    expect(participations.all()).toEqual([]);
  });

  it('refuses an unknown store', async () => {
    const { add, command } = await setup();

    await expect(add.execute({ ...command, storeId: 'unknown' })).rejects.toMatchObject({
      code: 'store-not-found',
    });
  });
});
