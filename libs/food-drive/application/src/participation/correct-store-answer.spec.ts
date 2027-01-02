import { describe, expect, it } from 'vitest';
import { CorrectStoreAnswer, DeclareStoreParticipation } from '../index.js';
import { surveySetup } from '../testing/index.js';

async function setup(status?: 'preparation' | 'running') {
  const {
    transaction,
    foodDrives,
    participations, validations,
    directory,
    clock,
  } = await surveySetup({ status });
  const correct = new CorrectStoreAnswer(transaction, foodDrives, participations, directory, clock);
  const declare = new DeclareStoreParticipation(transaction, foodDrives, participations, validations, directory, clock);
  const command = {
    foodDriveId: 'drive-2027',
    storeId: 'store-1',
    participates: true,
    reason: 'The store confirmed by phone',
    correctedBy: 'admin-1',
  };
  const answerOfCenter = (participates: boolean) =>
    declare.execute({
      foodDriveId: 'drive-2027',
      centerId: 'center-1',
      storeId: 'store-1',
      participates,
      declaredBy: 'manager-1',
    });
  return { participations, correct, command, answerOfCenter };
}

describe('CorrectStoreAnswer', () => {
  it('replaces the answer of the center, which stays in the history with the reason', async () => {
    const { participations, correct, command, answerOfCenter } = await setup();
    await answerOfCenter(false);

    await correct.execute(command);

    const store = await participations.find('drive-2027', 'store-1');
    expect(store?.status).toBe('participates');
    expect(store?.toSnapshot().history).toEqual([
      { type: 'answered', participates: false, by: 'manager-1', at: '2027-01-12T10:00:00.000Z' },
      {
        type: 'corrected',
        participates: true,
        reason: 'The store confirmed by phone',
        by: 'admin-1',
        at: '2027-01-12T10:00:00.000Z',
      },
    ]);
  });

  it('answers for a center that stayed silent', async () => {
    const { participations, correct, command } = await setup();

    await correct.execute(command);

    const store = await participations.find('drive-2027', 'store-1');
    expect(store?.status).toBe('participates');
    expect(store?.managingCenterId).toBe('center-1');
  });

  it('records nothing when the answer does not change', async () => {
    const { participations, correct, command, answerOfCenter } = await setup();
    await answerOfCenter(true);

    await correct.execute(command);

    expect((await participations.find('drive-2027', 'store-1'))?.toSnapshot().history).toHaveLength(
      1,
    );
  });

  it.each(['', '   '])('requires a reason, not "%s"', async (reason) => {
    const { participations, correct, command } = await setup();

    await expect(correct.execute({ ...command, reason })).rejects.toMatchObject({
      code: 'reason-required',
    });
    expect(participations.all()).toEqual([]);
  });

  it('is only possible before the start', async () => {
    const { correct, command } = await setup('running');

    await expect(correct.execute(command)).rejects.toMatchObject({
      code: 'food-drive-not-in-preparation',
    });
  });

  it('refuses an unknown store', async () => {
    const { correct, command } = await setup();

    await expect(correct.execute({ ...command, storeId: 'unknown' })).rejects.toMatchObject({
      code: 'store-not-found',
    });
  });
});

describe('after a correction', () => {
  it('lets the center answer again before the start: the last answer counts', async () => {
    const { participations, correct, command, answerOfCenter } = await setup();
    await correct.execute(command);

    await answerOfCenter(false);

    expect((await participations.find('drive-2027', 'store-1'))?.status).toBe('declines');
  });
});
