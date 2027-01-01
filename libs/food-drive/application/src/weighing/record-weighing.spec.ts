import { FoodDrive, Signature, StoreParticipation } from '@food-drive/food-drive-domain';
import type { Clock } from '@food-drive/shared-application';
import { describe, expect, it } from 'vitest';
import { RecordWeighing } from '../index.js';
import { surveySetup } from '../testing/index.js';

async function setup(status: 'preparation' | 'running' | 'finished' = 'running') {
  const {
    transaction,
    foodDrives,
    participations,
    directory,
    catalogs,
    weighings,
    progresses,
    clock,
  } = await surveySetup({
    status,
    now: '2027-02-06T10:00:00Z',
  });
  const signature = Signature.create('manager-1', new Date('2027-01-12T10:00:00Z'));
  // store-1 and store-2 participate; store-3, of center-2, declines;
  // store-4 has not answered.
  for (const [storeId, managingCenterId, participates] of [
    ['store-1', 'center-1', true],
    ['store-2', 'center-1', true],
    ['store-3', 'center-2', false],
    ['store-4', 'center-1', null],
  ] as const) {
    const store = StoreParticipation.open({
      foodDriveId: 'drive-2027',
      storeId,
      managingCenterId,
    });
    if (participates !== null) {
      store.answer(participates, signature);
    }
    await participations.save(store);
  }
  const record = new RecordWeighing(
    transaction,
    foodDrives,
    participations,
    weighings,
    progresses,
    catalogs,
    clock,
  );
  const command = {
    weighingId: 'weighing-1',
    foodDriveId: 'drive-2027',
    centerId: 'center-1',
    storeId: 'store-1',
    lines: [{ productId: 'beans', kilograms: 12.5 }],
    recordedBy: 'center-1-account',
  };
  return {
    directory,
    foodDrives,
    weighings,
    record,
    command,
    // The same use case, with a clock chosen by the test.
    recordWith: (other: Clock) =>
      new RecordWeighing(
        transaction,
        foodDrives,
        participations,
        weighings,
        progresses,
        catalogs,
        other,
      ),
  };
}

/** What is kept of the beans: the family comes from the catalog, never from the screen. */
const BEANS = { productId: 'beans', productCode: 'B1', productFamilyId: 'canned' };

describe('RecordWeighing', () => {
  it('records a weighing with its lines, its center and its date', async () => {
    const { weighings, record, command } = await setup();

    await record.execute(command);

    expect(weighings.all()).toEqual([
      {
        id: 'weighing-1',
        foodDriveId: 'drive-2027',
        storeId: 'store-1',
        centerId: 'center-1',
        number: 1,
        lines: [{ ...BEANS, kilograms: 13 }],
        recordedBy: 'center-1-account',
        recordedAt: '2027-02-06T10:00:00.000Z',
      },
    ]);
  });

  it('is dated with the instant that let it in, even when midnight passes meanwhile', async () => {
    const { weighings, command, recordWith } = await setup();
    // 15 March is the last day: the next reading of the clock is already 16 March in Paris.
    const instants = ['2027-03-15T22:59:59.999Z', '2027-03-15T23:00:00.000Z'];
    let read = 0;

    await recordWith({ now: () => new Date(instants[read++] ?? instants[1]!) }).execute(command);

    expect(weighings.all()).toMatchObject([{ recordedAt: instants[0] }]);
  });

  it('numbers the weighings of each store from 1', async () => {
    const { record, command } = await setup();

    expect(await record.execute(command)).toEqual({ id: 'weighing-1', number: 1 });
    expect(await record.execute({ ...command, weighingId: 'weighing-2' })).toEqual({
      id: 'weighing-2',
      number: 2,
    });
    expect(
      await record.execute({ ...command, weighingId: 'weighing-3', storeId: 'store-2' }),
    ).toEqual({ id: 'weighing-3', number: 1 });
  });

  it.each(['preparation', 'finished'] as const)('refuses a food drive in %s', async (status) => {
    const { weighings, record, command } = await setup(status);

    await expect(record.execute(command)).rejects.toMatchObject({
      code: 'food-drive-not-running',
    });
    expect(weighings.all()).toEqual([]);
  });

  it('refuses an unknown product', async () => {
    const { weighings, record, command } = await setup();
    const lines = [
      { productId: 'beans', kilograms: 1 },
      { productId: 'unknown', kilograms: 1 },
    ];

    await expect(record.execute({ ...command, lines })).rejects.toMatchObject({
      code: 'product-not-found',
    });
    expect(weighings.all()).toEqual([]);
  });

  it('keeps the products of its own year, whatever the directory becomes', async () => {
    const { directory, weighings, record, command } = await setup();

    directory.changeProduct({ id: 'beans', code: 'B2', familyId: 'vegetables' });
    await record.execute(command);

    expect(weighings.all().map(({ lines }) => lines)).toEqual([[{ ...BEANS, kilograms: 13 }]]);
  });

  it('refuses a product that the directory received after the start', async () => {
    const { directory, weighings, record, command } = await setup();
    directory.changeProduct({ id: 'honey', code: 'H1', familyId: 'sweets' });

    await expect(
      record.execute({ ...command, lines: [{ productId: 'honey', kilograms: 1 }] }),
    ).rejects.toMatchObject({ code: 'product-not-found' });
    expect(weighings.all()).toEqual([]);
  });

  it.each([
    ['a store that declines', 'center-2', 'store-3'],
    ['a silent store', 'center-1', 'store-4'],
    ['a store unknown to the food drive', 'center-1', 'store-9'],
  ])('refuses %s: nothing is recorded', async (_, centerId, storeId) => {
    const { weighings, record, command } = await setup();

    await expect(record.execute({ ...command, centerId, storeId })).rejects.toMatchObject({
      code: 'store-not-participating',
    });
    expect(weighings.all()).toEqual([]);
  });

  it('refuses the store of another center', async () => {
    const { weighings, record, command } = await setup();

    await expect(record.execute({ ...command, centerId: 'center-2' })).rejects.toMatchObject({
      code: 'store-managed-by-another-center',
    });
    expect(weighings.all()).toEqual([]);
  });
});

describe('a weighing sent twice', () => {
  it('is recorded once, and gets the same answer', async () => {
    const { weighings, record, command } = await setup();
    const first = await record.execute(command);

    expect(await record.execute(command)).toEqual(first);
    expect(weighings.all()).toHaveLength(1);
  });

  it('is recognised whatever the order of its lines, repeated ones included', async () => {
    const { weighings, record, command } = await setup();
    const canned = { productId: 'beans', kilograms: 10 };
    const more = { productId: 'beans', kilograms: 2 };
    const pasta = { productId: 'pasta', kilograms: 5 };
    const first = await record.execute({ ...command, lines: [canned, pasta, more, canned] });

    expect(await record.execute({ ...command, lines: [pasta, canned, canned, more] })).toEqual(
      first,
    );
    await expect(
      record.execute({ ...command, lines: [pasta, canned, more, more] }),
    ).rejects.toMatchObject({ code: 'weighing-already-recorded' });
    expect(weighings.all()).toHaveLength(1);
  });

  it('is recognised by its rounded weight: 12.3 kg then 12.8 kg are both 13 kg', async () => {
    const { weighings, record, command } = await setup();
    const shown = (kilograms: number) => ({
      ...command,
      lines: [{ productId: 'beans', kilograms }],
    });
    const first = await record.execute(shown(12.3));

    expect(await record.execute(shown(12.8))).toEqual(first);
    expect(weighings.all().map(({ lines }) => lines)).toEqual([
      [{ ...BEANS, kilograms: 13 }],
    ]);
  });

  it('gets the same answer even if the food drive finished in between', async () => {
    const { foodDrives, weighings, record, command } = await setup();
    const first = await record.execute(command);
    const foodDrive = (await foodDrives.findById('drive-2027')) as FoodDrive;
    await foodDrives.save(FoodDrive.restore({ ...foodDrive.toSnapshot(), status: 'finished' }));

    expect(await record.execute(command)).toEqual(first);
    expect(weighings.all()).toHaveLength(1);
  });

  it.each([
    ['another weight', { lines: [{ productId: 'beans', kilograms: 14 }] }],
    ['another product', { lines: [{ productId: 'pasta', kilograms: 12.5 }] }],
    [
      'one more line',
      {
        lines: [
          { productId: 'beans', kilograms: 12.5 },
          { productId: 'pasta', kilograms: 1 },
        ],
      },
    ],
    ['another store', { storeId: 'store-2' }],
    ['another center', { centerId: 'center-2' }],
    ['another food drive', { foodDriveId: 'drive-2028' }],
  ])('is refused with %s', async (_, change) => {
    const { weighings, record, command } = await setup();
    await record.execute(command);
    const before = structuredClone(weighings.all());

    await expect(record.execute({ ...command, ...change })).rejects.toMatchObject({
      code: 'weighing-already-recorded',
    });
    expect(weighings.all()).toEqual(before);
  });

  it('needs an id to be recognised', async () => {
    const { weighings, record, command } = await setup();

    await expect(record.execute({ ...command, weighingId: ' ' })).rejects.toMatchObject({
      code: 'weighing-id-required',
    });
    expect(weighings.all()).toEqual([]);
  });
});
