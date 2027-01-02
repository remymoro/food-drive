import { describe, expect, it } from 'vitest';
import {
  DeclareStoreParticipation,
  ListPendingCenters,
  ReassignStore,
  ValidateStoreList,
} from '../index.js';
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
  const declare = new DeclareStoreParticipation(
    transaction,
    foodDrives,
    participations,
    directory,
    clock,
  );
  return {
    directory,
    participations,
    validations,
    reassign: new ReassignStore(transaction, foodDrives, participations, directory, clock),
    /** The two stores of center-1 answer: one yes, one no. */
    answerAll: async () => {
      await declare.execute(answer);
      await declare.execute({ ...answer, storeId: 'store-2', participates: false });
    },
    validate: new ValidateStoreList(
      transaction,
      foodDrives,
      participations,
      validations,
      directory,
      clock,
    ),
    declare,
    pendingCenters: new ListPendingCenters(foodDrives, validations, directory),
  };
}

describe('ValidateStoreList', () => {
  it('signs the list with the time of the clock', async () => {
    const { validations, answerAll, validate } = await setup();
    await answerAll();

    await validate.execute(command);

    expect(await validations.findByFoodDrive('drive-2027')).toMatchObject([
      { centerId: 'center-1', signature: { by: 'manager-1', at: '2027-01-12T10:00:00.000Z' } },
    ]);
  });

  it('happens once: the first signature is not replaced', async () => {
    const { validations, answerAll, validate } = await setup();
    await answerAll();
    await validate.execute(command);

    await expect(
      validate.execute({ ...command, validatedBy: 'manager-2' }),
    ).rejects.toMatchObject({ code: 'store-list-already-validated' });
    expect(await validations.findByFoodDrive('drive-2027')).toMatchObject([
      { signature: { by: 'manager-1' } },
    ]);
  });

  it('waits for an answer from every store, yes or no', async () => {
    const { validations, declare, validate } = await setup();
    await declare.execute(answer);

    await expect(validate.execute(command)).rejects.toMatchObject({
      code: 'store-list-incomplete',
    });
    expect(await validations.findByFoodDrive('drive-2027')).toEqual([]);

    await declare.execute({ ...answer, storeId: 'store-2', participates: false });
    await validate.execute(command);
    expect(await validations.findByFoodDrive('drive-2027')).toHaveLength(1);
  });

  it('only waits for the stores that the center takes care of in this food drive', async () => {
    const { declare, reassign, validate } = await setup();
    const give = { foodDriveId: 'drive-2027', storeId: 'store-2', reassignedBy: 'admin-1' };
    await declare.execute(answer);
    await reassign.execute({ ...give, toCenterId: 'center-3' });

    await expect(validate.execute(command)).resolves.toBeUndefined();
    await expect(validate.execute({ ...command, centerId: 'center-3' })).rejects.toMatchObject({
      code: 'store-list-incomplete',
    });
  });

  it('accepts the empty list of a center without any store', async () => {
    const { validations, validate } = await setup();

    await validate.execute({ ...command, centerId: 'center-3' });

    expect(await validations.findByFoodDrive('drive-2027')).toMatchObject([
      { centerId: 'center-3' },
    ]);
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
  it('gives the centers that have not validated, with or without stores', async () => {
    const { answerAll, validate, pendingCenters } = await setup();
    await answerAll();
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
