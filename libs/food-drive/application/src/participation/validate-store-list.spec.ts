import { describe, expect, it } from 'vitest';
import {
  DeclareStoreParticipation,
  CorrectStoreAnswer,
  ListPendingCenters,
  ReassignStore,
  ValidateStoreList,
} from '../index.js';
import { InMemoryNotificationRepository, surveySetup } from '../testing/index.js';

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
    validations,
    directory,
    clock,
  );
  return {
    directory,
    participations,
    validations,
    reassign: new ReassignStore(
      transaction,
      foodDrives,
      participations,
      validations,
      new InMemoryNotificationRepository(),
      directory,
      clock,
    ),
    correct: new CorrectStoreAnswer(transaction, foodDrives, participations, directory, clock),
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

describe('a validated list', () => {
  /** center-1 validated its two stores: store-1 takes part, store-2 does not. */
  async function validated() {
    const world = await setup();
    await world.answerAll();
    await world.validate.execute(command);
    const statusOf = async (storeId: string) =>
      (await world.participations.find('drive-2027', storeId))?.status;
    const correct = (storeId: string, participates: boolean) =>
      world.correct.execute({
        foodDriveId: 'drive-2027',
        storeId,
        participates,
        reason: 'The store called',
        correctedBy: 'admin-1',
      });
    return { ...world, statusOf, correct };
  }

  it('is closed for the center, and still open for the administrator', async () => {
    const { declare, statusOf, correct } = await validated();

    await expect(declare.execute({ ...answer, participates: false })).rejects.toMatchObject({
      code: 'store-list-closed',
    });
    expect(await statusOf('store-1')).toBe('participates');

    await correct('store-1', false);
    expect(await statusOf('store-1')).toBe('declines');
  });

  it('leaves the other centers free to answer', async () => {
    const { declare, statusOf } = await validated();

    await declare.execute({ ...answer, centerId: 'center-2', storeId: 'store-3' });

    expect(await statusOf('store-3')).toBe('participates');
  });

  it('leaves a store that is created later to the administrator', async () => {
    const { directory, declare, statusOf, correct } = await validated();
    directory.attach('store-4', 'center-1');

    await expect(declare.execute({ ...answer, storeId: 'store-4' })).rejects.toMatchObject({
      code: 'store-list-closed',
    });
    expect(await statusOf('store-4')).toBeUndefined();

    await correct('store-4', true);
    expect(await statusOf('store-4')).toBe('participates');
  });

  describe('when stores move between centers', () => {
    const give = { foodDriveId: 'drive-2027', reassignedBy: 'admin-1' };

    it('keeps its answer closed in the next center, even one that still answers', async () => {
      const { declare, reassign, statusOf, correct } = await validated();
      await reassign.execute({ ...give, storeId: 'store-1', toCenterId: 'center-2' });

      await expect(
        declare.execute({ ...answer, centerId: 'center-2', participates: false }),
      ).rejects.toMatchObject({ code: 'store-answer-closed' });
      expect(await statusOf('store-1')).toBe('participates');

      await correct('store-1', false);
      expect(await statusOf('store-1')).toBe('declines');
    });

    it('opens again for a silent store that comes in, and only for it', async () => {
      const { validations, validate, declare, reassign, statusOf } = await validated();
      await reassign.execute({ ...give, storeId: 'store-3', toCenterId: 'center-1' });
      expect(await validations.findByFoodDrive('drive-2027')).toEqual([]);

      await expect(declare.execute({ ...answer, participates: false })).rejects.toMatchObject({
        code: 'store-answer-closed',
      });
      await expect(validate.execute(command)).rejects.toMatchObject({
        code: 'store-list-incomplete',
      });
      await declare.execute({ ...answer, storeId: 'store-3' });
      await validate.execute(command);

      expect([await statusOf('store-1'), await statusOf('store-3')]).toEqual([
        'participates',
        'participates',
      ]);
      expect(await validations.findByFoodDrive('drive-2027')).toHaveLength(1);
    });

    it('stays closed when the store that comes in has an answer', async () => {
      const { validations, declare, reassign } = await validated();
      await declare.execute({ ...answer, centerId: 'center-2', storeId: 'store-3' });
      await reassign.execute({ ...give, storeId: 'store-3', toCenterId: 'center-1' });

      expect(await validations.findByFoodDrive('drive-2027')).toHaveLength(1);
      await expect(declare.execute({ ...answer, storeId: 'store-3' })).rejects.toMatchObject({
        code: 'store-list-closed',
      });
    });

    it('does not open when one of its stores leaves', async () => {
      const { validations, reassign } = await validated();

      await reassign.execute({ ...give, storeId: 'store-1', toCenterId: 'center-2' });

      expect(await validations.findByFoodDrive('drive-2027')).toMatchObject([
        { centerId: 'center-1' },
      ]);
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
