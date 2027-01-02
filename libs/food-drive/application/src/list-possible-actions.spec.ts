import { SequentialIds } from '@food-drive/shared-application/testing';
import { DomainError } from '@food-drive/shared-domain';
import { describe, expect, it } from 'vitest';
import type { CenterAction, FoodDriveAction, Viewer } from './index.js';
import {
  InMemoryCenterProgressRepository,
  InMemoryDirectory,
  InMemoryFoodDriveCatalogRepository,
  InMemoryFoodDriveRepository,
  InMemoryFoodDriveTransaction,
  InMemoryNotificationRepository,
  InMemoryStoreListValidationRepository,
  InMemoryStoreParticipationRepository,
  InMemoryWeighingRepository,
} from './testing/index.js';
import { wireApplication } from './wire-application.js';

const reason = 'Forgotten parcels';
const ADMINISTRATOR: Viewer = { role: 'administrator' };

/** The centers are north (market and corner), south (plaza) and east (shop, which never answered). */
async function world() {
  let now = new Date('2027-01-10T09:00:00Z');
  const directory = new InMemoryDirectory(['north', 'south', 'east'])
    .attach('market', 'north')
    .attach('corner', 'north')
    .attach('plaza', 'south')
    .attach('shop', 'east');
  const app = wireApplication({
    transaction: new InMemoryFoodDriveTransaction(),
    drives: new InMemoryFoodDriveRepository(),
    stores: new InMemoryStoreParticipationRepository(),
    lists: new InMemoryStoreListValidationRepository(),
    catalogs: new InMemoryFoodDriveCatalogRepository(),
    weighings: new InMemoryWeighingRepository(),
    progresses: new InMemoryCenterProgressRepository(),
    notifications: new InMemoryNotificationRepository(),
    directory,
    ids: new SequentialIds('drive'),
    clock: { now: () => now },
  });
  const days = { name: 'Collecte 2027', startDay: '2027-02-05', endDay: '2027-03-15' };
  const foodDriveId = await app.create.execute(days);
  const weigh = (centerId: string, weighingId: string) =>
    app.record.execute({
      weighingId,
      foodDriveId,
      centerId,
      storeId: centerId === 'north' ? 'market' : 'plaza',
      lines: [{ productId: 'beans', kilograms: 5 }],
      recordedBy: centerId,
    });
  const cancel = (centerId: string, actor: Viewer) =>
    app.cancel.execute({ weighingId: `known-${centerId}`, reason, actor, cancelledBy: 'x' });
  const center = (centerId: string) => ({ foodDriveId, centerId });

  return {
    app,
    directory,
    foodDriveId,
    at: (instant: string) => {
      now = new Date(instant);
    },
    weigh,
    answer: (centerId: string, storeId: string) =>
      app.declare.execute({ ...center(centerId), storeId, participates: true, declaredBy: 'x' }),
    validate: (centerId: string) =>
      app.validate.execute({ ...center(centerId), validatedBy: 'x' }),
    /** The real actions, as the API runs them. */
    onFoodDrive: {
      edit: () => app.edit.execute({ foodDriveId, ...days, name: 'Renamed' }),
      'correct-store-answer': () =>
        app.correct.execute({
          foodDriveId,
          storeId: 'corner',
          participates: true,
          reason,
          correctedBy: 'x',
        }),
      'reassign-store': () =>
        app.reassign.execute({
          foodDriveId,
          storeId: 'corner',
          toCenterId: 'south',
          reassignedBy: 'x',
        }),
      start: () => app.start.execute(foodDriveId),
      'add-store': () =>
        app.add.execute({ foodDriveId, storeId: 'shop', reason, addedBy: 'x' }),
      'remove-store': () =>
        app.remove.execute({ foodDriveId, storeId: 'corner', reason, removedBy: 'x' }),
      'approve-closure': () => app.approve.execute({ foodDriveId, approvedBy: 'x' }),
      reopen: () => app.reopen.execute({ foodDriveId, reason, reopenedBy: 'x' }),
    } satisfies Record<FoodDriveAction, () => Promise<unknown>>,
    byCenter: (centerId: string) =>
      ({
        'answer-for-store': () =>
          app.declare.execute({
            ...center(centerId),
            storeId: centerId === 'north' ? 'market' : 'plaza',
            participates: false,
            declaredBy: 'x',
          }),
        'validate-store-list': () =>
          app.validate.execute({ ...center(centerId), validatedBy: 'x' }),
        weigh: () => weigh(centerId, 'trial'),
        'cancel-weighing': () => cancel(centerId, { role: 'center', centerId }),
        complete: () => app.complete.execute({ ...center(centerId), reason, completedBy: 'x' }),
      }) satisfies Partial<Record<CenterAction, () => Promise<unknown>>>,
    onCenter: (centerId: string) =>
      ({
        'validate-store-list': () =>
          app.validate.execute({ ...center(centerId), validatedBy: 'admin' }),
        remind: () => app.remind.execute(center(centerId)),
        'cancel-weighing': () => cancel(centerId, ADMINISTRATOR),
        'force-completion': () => app.force.execute({ ...center(centerId), forcedBy: 'x' }),
        reopen: () => app.reopenCenter.execute({ ...center(centerId), reason, reopenedBy: 'x' }),
      }) satisfies Partial<Record<CenterAction, () => Promise<unknown>>>,
  };
}
type World = Awaited<ReturnType<typeof world>>;

/** Each situation continues the one that it names first. */
const SITUATIONS: Record<string, (world: World) => Promise<unknown>> = {
  'just created': async () => {},
  'created, with every answer of north': async (w) => {
    await w.answer('north', 'market');
    await w.answer('north', 'corner');
  },
  'created, with north reminded': async (w) => w.onCenter('north').remind(),
  'waiting for its first day': async (w) => {
    await SITUATIONS['created, with every answer of north']?.(w);
    await w.answer('south', 'plaza');
    await w.validate('north');
  },
  'on its first day without any store': async (w) => w.at('2027-02-05T08:00:00Z'),
  'ready to start, without any product': async (w) => {
    await SITUATIONS['ready to start']?.(w);
    w.directory.products = async () => [];
  },
  'ready to start': async (w) => {
    await SITUATIONS['waiting for its first day']?.(w);
    w.at('2027-02-05T08:00:00Z');
  },
  running: async (w) => {
    await SITUATIONS['ready to start']?.(w);
    await w.app.start.execute(w.foodDriveId);
    await w.weigh('north', 'known-north');
    await w.weigh('south', 'known-south');
  },
  'running with north done': async (w) => {
    await SITUATIONS.running?.(w);
    await w.byCenter('north').complete();
  },
  'running with north reopened': async (w) => {
    await SITUATIONS['running with north done']?.(w);
    await w.onCenter('north').reopen();
  },
  'after its last day': async (w) => {
    await SITUATIONS['running with north done']?.(w);
    w.at('2027-03-16T09:00:00Z');
  },
  'waiting for its closure': async (w) => {
    await SITUATIONS['after its last day']?.(w);
    await w.onCenter('south')['force-completion']();
  },
  finished: async (w) => {
    await SITUATIONS['waiting for its closure']?.(w);
    await w.onFoodDrive['approve-closure']();
  },
  'in correction': async (w) => {
    await SITUATIONS.finished?.(w);
    await w.onFoodDrive.reopen();
  },
  'in correction with south reopened': async (w) => {
    await SITUATIONS['in correction']?.(w);
    await w.onCenter('south').reopen();
  },
};

async function reach(situation: string): Promise<World> {
  const reached = await world();
  await SITUATIONS[situation]?.(reached);
  return reached;
}

/** Tries each action for real, every time in a new world. */
async function accepted(
  situation: string,
  actionsIn: (world: World) => Record<string, () => Promise<unknown>>,
): Promise<string[]> {
  const names: string[] = [];
  for (const name of Object.keys(actionsIn(await world()))) {
    try {
      await actionsIn(await reach(situation))[name]?.();
      names.push(name);
    } catch (error) {
      if (!(error instanceof DomainError)) {
        throw error;
      }
    }
  }
  return names.sort();
}

describe.each(Object.keys(SITUATIONS))('the possible actions of a food drive %s', (situation) => {
  it('are the ones that the administrator can really do', async () => {
    const { app, foodDriveId } = await reach(situation);

    const { foodDrive, centers } = await app.possible.execute(ADMINISTRATOR, foodDriveId);

    expect(foodDrive.toSorted()).toEqual(await accepted(situation, (w) => w.onFoodDrive));
    expect(centers.map(({ id }) => id)).toEqual(['north', 'south', 'east']);
    for (const { id, actions } of centers) {
      expect(actions.toSorted()).toEqual(await accepted(situation, (w) => w.onCenter(id)));
    }
  });

  it('say why it cannot start, in the words of the start itself', async () => {
    const { app, foodDriveId, onFoodDrive } = await reach(situation);
    const isPreparing = situation.match(/created|waiting for its first|ready|without any store/);

    const { startRefusal } = await app.possible.execute(ADMINISTRATOR, foodDriveId);
    const north = await app.possible.execute({ role: 'center', centerId: 'north' }, foodDriveId);

    const answer = await onFoodDrive.start().then(
      () => undefined,
      (error: DomainError) => error.code,
    );
    expect(startRefusal).toBe(isPreparing ? answer : undefined);
    expect(north).not.toHaveProperty('startRefusal');
  });

  it.each(['north', 'south'])('are the ones that %s can really do', async (centerId) => {
    const { app, foodDriveId } = await reach(situation);

    const possible = await app.possible.execute({ role: 'center', centerId }, foodDriveId);

    expect(possible.foodDrive).toEqual([]);
    expect(possible.centers.map(({ id }) => id)).toEqual([centerId]);
    expect(possible.centers[0]?.actions.toSorted()).toEqual(
      await accepted(situation, (w) => w.byCenter(centerId)),
    );
  });
});

describe('the possible actions', () => {
  it.each([
    ['just created', 'food-drive-start-too-early'],
    ['on its first day without any store', 'food-drive-without-store'],
    ['ready to start, without any product', 'food-drive-without-product'],
    ['ready to start', undefined],
  ])('tell the administrator of a food drive %s: %s', async (situation, refusal) => {
    const { app, foodDriveId } = await reach(situation);

    expect((await app.possible.execute(ADMINISTRATOR, foodDriveId)).startRefusal).toBe(refusal);
  });

  /** The comparisons above would also pass on two empty lists. */
  it('are all met at least once', async () => {
    const met = new Set<string>();
    for (const situation of Object.keys(SITUATIONS)) {
      const { app, foodDriveId } = await reach(situation);
      for (const viewer of [ADMINISTRATOR, { role: 'center', centerId: 'north' }] as const) {
        const { foodDrive, centers } = await app.possible.execute(viewer, foodDriveId);
        foodDrive.forEach((action) => met.add(`food drive: ${action}`));
        centers.forEach(({ actions }) => actions.forEach((action) => met.add(action)));
      }
    }
    const { onFoodDrive, byCenter, onCenter } = await world();

    expect([...met].sort()).toEqual(
      [
        ...Object.keys(onFoodDrive).map((action) => `food drive: ${action}`),
        ...new Set([...Object.keys(byCenter('north')), ...Object.keys(onCenter('north'))]),
      ].sort(),
    );
  });

  it('change nothing when they are read', async () => {
    const { app, foodDriveId } = await reach('ready to start');

    const first = await app.possible.execute(ADMINISTRATOR, foodDriveId);

    expect(first.foodDrive).toContain('start');
    expect(await app.possible.execute(ADMINISTRATOR, foodDriveId)).toEqual(first);
  });

  it('of a center without any participating store are only to prepare', async () => {
    const east = { role: 'center', centerId: 'east' } as const;
    const preparing = await reach('just created');
    const running = await reach('running');

    expect((await preparing.app.possible.execute(east, preparing.foodDriveId)).centers).toEqual([
      { id: 'east', actions: ['answer-for-store'] },
    ]);
    expect((await running.app.possible.execute(east, running.foodDriveId)).centers).toEqual([
      { id: 'east', actions: [] },
    ]);
  });

  it('of a center that left since are still there to correct a reopened food drive', async () => {
    const { app, directory, foodDriveId, onCenter, weigh, byCenter } = await reach('in correction');
    directory.leave('north');

    const before = await app.possible.execute(ADMINISTRATOR, foodDriveId);
    expect(before.centers.find(({ id }) => id === 'north')?.actions).toEqual(['reopen']);

    await onCenter('north').reopen();
    await weigh('north', 'late');
    const north = await app.possible.execute({ role: 'center', centerId: 'north' }, foodDriveId);
    expect(north.centers[0]?.actions).toEqual(['weigh', 'cancel-weighing', 'complete']);
    await byCenter('north').complete();
    const after = await app.possible.execute(ADMINISTRATOR, foodDriveId);
    expect(after.foodDrive).toContain('approve-closure');
  });

  it('refuse an unknown food drive', async () => {
    const { app } = await world();

    await expect(app.possible.execute(ADMINISTRATOR, 'unknown')).rejects.toMatchObject({
      code: 'food-drive-not-found',
    });
  });
});
