import { describe, expect, it } from 'vitest';
import { DeclareStoreParticipation, ListPendingCenters, ValidateStoreList } from '../index.js';
import { surveySetup } from '../testing/index.js';

const command = { foodDriveId: 'drive-2027', centerId: 'center-1', validatedBy: 'manager-1' };
const answer = {
  foodDriveId: 'drive-2027',
  centerId: 'center-1',
  storeId: 'store-1',
  participates: true,
  declaredBy: 'manager-1',
};

async function setup(options?: Parameters<typeof surveySetup>[0]) {
  const {
    transaction,
    foodDrives,
    participations,
    validations,
    directory,
    clock,
  } = await surveySetup(options);
  return {
    participations,
    validations,
    validate: new ValidateStoreList(transaction, foodDrives, validations, directory, clock),
    declare: new DeclareStoreParticipation(transaction, foodDrives, participations, directory, clock),
    pendingCenters: new ListPendingCenters(foodDrives, validations, directory),
  };
}

describe('ValidateStoreList', () => {
  it('signs the list with the time of the clock', async () => {
    const { validations, validate } = await setup();

    await validate.execute(command);

    expect(await validations.findByFoodDrive('drive-2027')).toMatchObject([
      { centerId: 'center-1', signature: { by: 'manager-1', at: '2027-01-12T10:00:00.000Z' } },
    ]);
  });

  it('happens once: the first signature is not replaced', async () => {
    const { validations, validate } = await setup();
    await validate.execute(command);

    await expect(
      validate.execute({ ...command, validatedBy: 'manager-2' }),
    ).rejects.toMatchObject({ code: 'store-list-already-validated' });
    expect(await validations.findByFoodDrive('drive-2027')).toMatchObject([
      { signature: { by: 'manager-1' } },
    ]);
  });

  it('does not prevent a silent store from answering later', async () => {
    const { participations, declare, validate } = await setup();
    await validate.execute(command);

    await declare.execute(answer);

    expect((await participations.find('drive-2027', 'store-1'))?.status).toBe('participates');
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
  it('gives the centers that have not validated, with or without stores or answers', async () => {
    const { declare, validate, pendingCenters } = await setup();
    await declare.execute(answer);
    expect(await pendingCenters.execute('drive-2027')).toEqual([
      'center-1',
      'center-2',
      'center-3',
    ]);

    await validate.execute(command);

    expect(await pendingCenters.execute('drive-2027')).toEqual(['center-2', 'center-3']);
  });

  it('refuses an unknown food drive', async () => {
    const { pendingCenters } = await setup();

    await expect(pendingCenters.execute('unknown')).rejects.toMatchObject({
      code: 'food-drive-not-found',
    });
  });
});
