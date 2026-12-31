import type { FoodDriveTransaction } from '@food-drive/food-drive-application';
import { InMemoryFoodDriveTransaction } from '@food-drive/food-drive-application/testing';
import { FoodDrive } from '@food-drive/food-drive-domain';
import { type Database, openDatabase } from '@food-drive/shared-infrastructure';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PrismaFoodDriveRepository, PrismaFoodDriveTransaction } from './index.js';
import { useFoodDriveDatabase } from './testing/food-drive-database.js';

const test = useFoodDriveDatabase();
let otherServer: Database;
beforeAll(() => {
  otherServer = openDatabase(test.current.url);
});
afterAll(() => otherServer.$disconnect());

/** An action that stays in the middle of its work until the test lets it go. */
function pausedAction() {
  let release = () => {};
  let enter = () => {};
  const released = new Promise<void>((resolve) => (release = resolve));
  const entered = new Promise<void>((resolve) => (enter = resolve));
  const work = async () => {
    enter();
    await released;
  };
  return { work, entered, release };
}

const aMoment = () => new Promise((resolve) => setTimeout(resolve, 100));

describe.each([
  [
    'in memory',
    () => {
      const transaction = new InMemoryFoodDriveTransaction();
      return [transaction, transaction] as const;
    },
  ],
  [
    'in PostgreSQL, from two servers',
    () =>
      [
        new PrismaFoodDriveTransaction(test.current.database),
        new PrismaFoodDriveTransaction(otherServer),
      ] as const,
  ],
])('the actions on a food drive %s', (_, open) => {
  it('run one after the other on the same food drive', async () => {
    const [here, there] = open();
    const steps: string[] = [];
    const paused = pausedAction();
    const first = here.run('drive-2027', async () => {
      await paused.work();
      steps.push('first');
    });
    await paused.entered;

    const second = there.run('drive-2027', async () => {
      steps.push('second');
    });
    await aMoment();
    expect(steps).toEqual([]);

    paused.release();
    await Promise.all([first, second]);
    expect(steps).toEqual(['first', 'second']);
  });

  it('do not wait for another food drive', async () => {
    const [here, there] = open();
    const paused = pausedAction();
    const first = here.run('drive-2027', paused.work);
    await paused.entered;

    expect(await there.run('drive-2028', async () => 'done')).toBe('done');

    paused.release();
    await first;
  });

  it('give back the error of the work, and let the next one run', async () => {
    const [here, there] = open();
    const failed = here.run('drive-2027', () => Promise.reject(new Error('Refused')));

    await expect(failed).rejects.toThrow('Refused');
    expect(await there.run('drive-2027', async () => 'done')).toBe('done');
  });
});

describe('a transaction in PostgreSQL', () => {
  const open = (waitMs?: number): FoodDriveTransaction =>
    new PrismaFoodDriveTransaction(test.current.database, waitMs);
  const renamed = (year: number) =>
    FoodDrive.restore({
      id: `drive-${year}`,
      name: 'Renamed',
      startDay: `${year}-02-05`,
      endDay: `${year}-03-15`,
      status: 'running',
    });
  const nameOf = async (id: string) =>
    (await new PrismaFoodDriveRepository(test.current.database).findById(id))?.toSnapshot().name;

  it('saves everything, or nothing when an error comes in the middle', async () => {
    const foodDrives = new PrismaFoodDriveRepository(test.current.database);
    const work = async () => {
      await foodDrives.save(renamed(2027));
      await foodDrives.save(renamed(2028));
    };

    await expect(
      open().run('drive-2027', async () => {
        await work();
        throw new Error('Power cut');
      }),
    ).rejects.toThrow('Power cut');
    expect([await nameOf('drive-2027'), await nameOf('drive-2028')]).toEqual([
      'Collecte 2027',
      'Collecte 2028',
    ]);

    await open().run('drive-2027', work);
    expect([await nameOf('drive-2027'), await nameOf('drive-2028')]).toEqual([
      'Renamed',
      'Renamed',
    ]);
  });

  // More actions than connections: some wait for the food drive, others for a connection.
  it.each([1, 30])('refuses %i actions that wait for too long', async (howMany) => {
    const paused = pausedAction();
    const first = open().run('drive-2027', paused.work);
    await paused.entered;

    const late = await Promise.allSettled(
      Array.from({ length: howMany }, () => open(200).run('drive-2027', async () => 'done')),
    );
    expect(late.map((result) => result.status === 'rejected' && result.reason.code)).toEqual(
      Array.from({ length: howMany }, () => 'food-drive-busy'),
    );

    paused.release();
    await first;
    expect(await open(200).run('drive-2027', async () => 'done')).toBe('done');
  });
});
