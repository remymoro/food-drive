import { CenterProgress, FoodDrive, Signature } from '@food-drive/food-drive-domain';
import { describe, expect, it, vi } from 'vitest';
import { AddStoreDuringFoodDrive, DeclareStoreParticipation } from '../index.js';
import { InMemoryEventBus, surveySetup } from '../testing/index.js';

async function setup(status: 'preparation' | 'running' = 'running') {
  const {
    transaction,
    foodDrives,
    participations, validations,
    progresses,
    directory,
    clock,
  } = await surveySetup({
    status,
    now: '2027-02-08T09:30:00Z',
  });
  const add = new AddStoreDuringFoodDrive(
    transaction,
    foodDrives,
    participations,
    progresses,
    directory,
    clock,
    new InMemoryEventBus(),
  );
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
  return {
    transaction,
    foodDrives,
    participations,
    validations,
    progresses,
    directory,
    clock,
    add,
    command,
    added,
  };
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
    const { transaction, foodDrives, participations, progresses, directory, clock } = context;
    const { validations, command, added } = context;
    const declare = new DeclareStoreParticipation(
      transaction,
      foodDrives,
      participations,
      validations,
      directory,
      clock,
    );
    await declare.execute({
      foodDriveId: 'drive-2027',
      centerId: 'center-1',
      storeId: 'store-1',
      participates: false,
      declaredBy: 'manager-1',
    });
    const running = (await surveySetup({ status: 'running' })).foodDrives;
    directory.attach('store-1', 'center-2');

    const add = new AddStoreDuringFoodDrive(
      transaction,
      running,
      participations,
      progresses,
      directory,
      clock,
      new InMemoryEventBus(),
    );
    await add.execute(command);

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

  it('refuses a store of a center that is done: reopen the center first', async () => {
    const { participations, progresses, add, command } = await setup();
    // The center takes part with another store.
    await add.execute({ ...command, storeId: 'store-2' });
    const progress = CenterProgress.open('drive-2027', 'center-1');
    progress.complete(
      { hasWeighed: true, reason: undefined },
      Signature.create('center-1-account', new Date('2027-02-08T08:00:00Z')),
    );
    await progresses.save(progress);

    await expect(add.execute(command)).rejects.toMatchObject({ code: 'center-entry-completed' });
    expect(await participations.find('drive-2027', 'store-1')).toBeUndefined();
  });

  it('does not save the food drive when no closure was requested', async () => {
    const { foodDrives, add, command } = await setup();
    const save = vi.spyOn(foodDrives, 'save');

    await add.execute(command);

    expect(save).not.toHaveBeenCalled();
  });

  it('cancels a closure request: the new store has to be weighed', async () => {
    const { foodDrives, add, command } = await setup();
    const foodDrive = (await foodDrives.findById('drive-2027')) as FoodDrive;
    foodDrive.requestClosure();
    await foodDrives.save(foodDrive);

    await add.execute(command);

    const saved = (await foodDrives.findById('drive-2027'))?.toSnapshot();
    expect(saved?.closureRequested).toBeUndefined();
  });

  it('refuses an unknown store', async () => {
    const { add, command } = await setup();

    await expect(add.execute({ ...command, storeId: 'unknown' })).rejects.toMatchObject({
      code: 'store-not-found',
    });
  });
});
