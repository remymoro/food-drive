import { Signature, StoreParticipation } from '@food-drive/food-drive-domain';
import { describe, expect, it } from 'vitest';
import { StartFoodDrive } from '../index.js';
import { InMemoryDirectory, InMemoryEventBus, surveySetup } from '../testing/index.js';

const FIRST_DAY = '2027-02-05T08:00:00Z';
const signature = Signature.create('manager-1', new Date('2027-01-12T10:00:00Z'));

/** Saves the answer of a store: true, false, or null when it stays silent. */
async function setup(answers: Record<string, boolean | null>, now = FIRST_DAY) {
  const { transaction, foodDrives, participations, catalogs, directory, clock } = await surveySetup({ now });
  for (const [storeId, answer] of Object.entries(answers)) {
    const store = StoreParticipation.open({
      foodDriveId: 'drive-2027',
      storeId,
      managingCenterId: 'center-1',
    });
    if (answer !== null) {
      store.answer(answer, signature);
    }
    await participations.save(store);
  }
  const startWith = (products: Pick<InMemoryDirectory, 'products'>) =>
    new StartFoodDrive(
      transaction,
      foodDrives,
      participations,
      catalogs,
      Object.assign(Object.create(directory) as InMemoryDirectory, products),
      clock,
      new InMemoryEventBus(),
    );
  const start = startWith({ products: () => directory.products() });
  const status = async () => (await foodDrives.findById('drive-2027'))?.status;
  return { participations, catalogs, directory, start, startWith, status };
}

describe('StartFoodDrive', () => {
  it('starts with one participating store, even if others are silent or decline', async () => {
    const { participations, start, status } = await setup({
      'store-1': true,
      'store-2': false,
      'store-3': null,
    });

    await start.execute('drive-2027');

    expect(await status()).toBe('running');
    // The silence is kept as it is: it does not become a refusal.
    expect((await participations.find('drive-2027', 'store-3'))?.status).toBe('unanswered');
  });

  it('does not count silent stores and refusals as participating', async () => {
    const { start, status } = await setup({ 'store-1': false, 'store-2': null });

    await expect(start.execute('drive-2027')).rejects.toMatchObject({
      code: 'food-drive-without-store',
    });
    expect(await status()).toBe('preparation');
  });

  it('waits for the first day, given by the clock', async () => {
    const { start, status } = await setup({ 'store-1': true }, '2027-02-04T08:00:00Z');

    await expect(start.execute('drive-2027')).rejects.toMatchObject({
      code: 'food-drive-start-too-early',
    });
    expect(await status()).toBe('preparation');
  });

  it('freezes the products of the directory, at the instant of the start', async () => {
    const { catalogs, directory, start } = await setup({ 'store-1': true });
    expect(await catalogs.find('drive-2027')).toBeUndefined();

    await start.execute('drive-2027');
    directory.changeProduct({ id: 'beans', code: 'B2', familyId: 'vegetables' });
    directory.changeProduct({ id: 'honey', code: 'H1', familyId: 'sweets' });

    expect((await catalogs.find('drive-2027'))?.toSnapshot()).toEqual({
      foodDriveId: 'drive-2027',
      frozenAt: '2027-02-05T08:00:00.000Z',
      products: [
        { id: 'beans', code: 'B1', familyId: 'canned' },
        { id: 'pasta', code: 'P1', familyId: 'starches' },
      ],
    });
  });

  it('refuses to start without any product', async () => {
    const { startWith, status } = await setup({ 'store-1': true });

    await expect(
      startWith({ products: async () => [] }).execute('drive-2027'),
    ).rejects.toMatchObject({ code: 'food-drive-without-product' });
    expect(await status()).toBe('preparation');
  });

  it('refuses an unknown food drive', async () => {
    const { start } = await setup({});

    await expect(start.execute('unknown')).rejects.toMatchObject({ code: 'food-drive-not-found' });
  });
});
