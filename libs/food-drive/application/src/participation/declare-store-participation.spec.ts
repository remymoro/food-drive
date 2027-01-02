import { describe, expect, it } from 'vitest';
import { DeclareStoreParticipation } from '../index.js';
import { surveySetup } from '../testing/index.js';

const command = {
  foodDriveId: 'drive-2027',
  centerId: 'center-1',
  storeId: 'store-1',
  participates: true,
  declaredBy: 'manager-1',
};

async function setup(options?: Parameters<typeof surveySetup>[0]) {
  const { transaction, foodDrives, participations, validations, directory, clock } = await surveySetup(options);
  const declare = new DeclareStoreParticipation(transaction, foodDrives, participations, validations, directory, clock);
  return { participations, directory, declare };
}

describe('DeclareStoreParticipation', () => {
  it('keeps the answers of a center, each with its author and the time of the clock', async () => {
    const { participations, declare } = await setup();

    await declare.execute(command);
    await declare.execute({ ...command, storeId: 'store-2', participates: false });

    const signature = { by: 'manager-1', at: '2027-01-12T10:00:00.000Z' };
    expect(participations.all()).toMatchObject([
      { storeId: 'store-1', managingCenterId: 'center-1', history: [{ participates: true, ...signature }] },
      { storeId: 'store-2', managingCenterId: 'center-1', history: [{ participates: false, ...signature }] },
    ]);
  });

  it('corrects an answer, and keeps the previous one', async () => {
    const { participations, declare } = await setup();
    await declare.execute(command);

    await declare.execute({ ...command, participates: false, declaredBy: 'admin-1' });

    expect(participations.all()).toMatchObject([
      {
        history: [
          { participates: true, by: 'manager-1' },
          { participates: false, by: 'admin-1' },
        ],
      },
    ]);
  });

  it.each([
    ['of another center', 'store-3'],
    ['that does not exist', 'unknown'],
  ])('refuses a store %s', async (_, storeId) => {
    const { participations, declare } = await setup();

    await expect(declare.execute({ ...command, storeId })).rejects.toMatchObject({
      code: 'store-not-in-center',
    });
    expect(participations.all()).toEqual([]);
  });

  it('is only possible during the preparation', async () => {
    const { declare } = await setup({ status: 'running' });

    await expect(declare.execute(command)).rejects.toMatchObject({
      code: 'food-drive-not-in-preparation',
    });
  });

  it('refuses an unknown food drive', async () => {
    const { declare } = await setup();

    await expect(declare.execute({ ...command, foodDriveId: 'unknown' })).rejects.toMatchObject({
      code: 'food-drive-not-found',
    });
  });

  describe('when a store moves to another center after its answer', () => {
    async function moved() {
      const context = await setup();
      await context.declare.execute(command);
      context.directory.attach('store-1', 'center-2');
      return context;
    }

    it('keeps its managing center for this food drive', async () => {
      const { participations } = await moved();

      expect(participations.all()).toMatchObject([{ managingCenterId: 'center-1' }]);
    });

    it('refuses an answer from the new center', async () => {
      const { participations, declare } = await moved();

      await expect(
        declare.execute({ ...command, centerId: 'center-2', declaredBy: 'manager-2' }),
      ).rejects.toMatchObject({ code: 'store-managed-by-another-center' });
      expect(participations.all()).toMatchObject([{ managingCenterId: 'center-1' }]);
    });
  });

  it('lets a store that moved before answering be declared by its new center', async () => {
    const { participations, directory, declare } = await setup();
    directory.attach('store-1', 'center-2');

    await declare.execute({ ...command, centerId: 'center-2' });

    expect(participations.all()).toMatchObject([{ managingCenterId: 'center-2' }]);
  });
});
