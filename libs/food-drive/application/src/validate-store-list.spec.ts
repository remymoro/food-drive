import { describe, expect, it } from 'vitest';
import { DeclareStoreParticipation, ListPendingCenters, ValidateStoreList } from './index.js';
import { surveySetup } from './testing/index.js';

const command = { foodDriveId: 'drive-2027', centerId: 'center-1', validatedBy: 'manager-1' };

async function setup(options?: Parameters<typeof surveySetup>[0]) {
  const { foodDrives, storeLists, directory, clock } = await surveySetup(options);
  return {
    storeLists,
    validate: new ValidateStoreList(foodDrives, storeLists, directory, clock),
    declare: new DeclareStoreParticipation(foodDrives, storeLists, directory, clock),
    pendingCenters: new ListPendingCenters(foodDrives, storeLists, directory),
  };
}

describe('ValidateStoreList', () => {
  it('keeps the answers and signs the list with the time of the clock', async () => {
    const { storeLists, declare, validate } = await setup();
    await declare.execute({
      foodDriveId: 'drive-2027',
      centerId: 'center-1',
      storeId: 'store-1',
      participates: true,
      declaredBy: 'manager-1',
    });

    await validate.execute(command);

    const list = await storeLists.find('drive-2027', 'center-1');
    expect(list?.participationOf('store-1')).toBe('participates');
    expect(list?.toSnapshot().validation).toEqual({
      by: 'manager-1',
      at: '2027-01-12T10:00:00.000Z',
    });
  });

  it('is only possible during the preparation', async () => {
    const { validate } = await setup({ status: 'running' });

    await expect(validate.execute(command)).rejects.toMatchObject({
      code: 'food-drive-not-in-preparation',
    });
  });

  it('refuses an unknown center', async () => {
    const { validate } = await setup();

    await expect(validate.execute({ ...command, centerId: 'unknown' })).rejects.toMatchObject({
      code: 'center-not-found',
    });
  });
});

describe('ListPendingCenters', () => {
  it('gives the centers that have not validated, answers or not', async () => {
    const { declare, validate, pendingCenters } = await setup();
    await declare.execute({
      foodDriveId: 'drive-2027',
      centerId: 'center-2',
      storeId: 'store-3',
      participates: true,
      declaredBy: 'manager-2',
    });
    expect(await pendingCenters.execute('drive-2027')).toEqual(['center-1', 'center-2']);

    await validate.execute(command);

    expect(await pendingCenters.execute('drive-2027')).toEqual(['center-2']);
  });

  it('refuses an unknown food drive', async () => {
    const { pendingCenters } = await setup();

    await expect(pendingCenters.execute('unknown')).rejects.toMatchObject({
      code: 'food-drive-not-found',
    });
  });
});
