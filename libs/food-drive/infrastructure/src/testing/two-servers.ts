import {
  type Adapters,
  SequentialIds,
  wireApplication,
} from '@food-drive/food-drive-application/testing';
import type { Clock } from '@food-drive/shared-application';
import { FixedClock } from '@food-drive/shared-application/testing';
import { type Database, openDatabase } from '@food-drive/shared-infrastructure';
import { afterAll, beforeAll } from 'vitest';
import {
  PrismaCenterProgressRepository,
  PrismaDirectory,
  PrismaFoodDriveRepository,
  PrismaFoodDriveTransaction,
  PrismaNotificationRepository,
  PrismaStoreListValidationRepository,
  PrismaStoreParticipationRepository,
  PrismaWeighingRepository,
} from '../index.js';
import { useFoodDriveDatabase } from './food-drive-database.js';

/** The application on PostgreSQL. */
export function serverOn(database: Database, clock: Clock) {
  const adapters: Adapters = {
    transaction: new PrismaFoodDriveTransaction(database),
    drives: new PrismaFoodDriveRepository(database),
    stores: new PrismaStoreParticipationRepository(database),
    lists: new PrismaStoreListValidationRepository(database),
    weighings: new PrismaWeighingRepository(database),
    progresses: new PrismaCenterProgressRepository(database),
    notifications: new PrismaNotificationRepository(database),
    directory: new PrismaDirectory(database),
    ids: new SequentialIds('drive'),
    clock,
  };
  return { ...adapters, ...wireApplication(adapters) };
}

/**
 * Two servers on one database. north has market and corner, south has plaza, east
 * has shop.
 */
export function useTwoServers(now: string) {
  const test = useFoodDriveDatabase();
  const servers = {} as {
    here: ReturnType<typeof serverOn>;
    there: ReturnType<typeof serverOn>;
  };
  let otherDatabase: Database;
  beforeAll(async () => {
    otherDatabase = openDatabase(test.current.url);
    servers.here = serverOn(test.current.database, new FixedClock(now));
    servers.there = serverOn(otherDatabase, new FixedClock(now));
    await test.current.query(`
      INSERT INTO directory.center (id, name) VALUES 
        ('north', 'North'), ('south', 'South'), ('east', 'East');
      INSERT INTO directory.store (id, name, center_id) VALUES
        ('market', 'Market', 'north'), ('corner', 'Corner', 'north'),
        ('plaza', 'Plaza', 'south'), ('shop', 'Shop', 'east');
      INSERT INTO directory.product_family (id, name) VALUES ('rice', 'Rice');`);
  });
  afterAll(() => otherDatabase.$disconnect());

  /**
   * The food drive is busy while both actions arrive, in this order. An action that
   * does not wait for its turn then decides on what it read too early.
   * @returns for each action, `done` or the code of the refusal
   */
  async function together(...actions: (() => Promise<unknown>)[]): Promise<string[]> {
    let release = () => {};
    const released = new Promise<void>((resolve) => (release = resolve));
    const busy = await new Promise<{ end: Promise<void> }>((resolve) => {
      const end = new PrismaFoodDriveTransaction(test.current.database).run('drive-2027', () => {
        resolve({ end });
        return released;
      });
    });
    // Started from here, and not from the work above: they would join its transaction.
    const outcomes: Promise<string>[] = [];
    for (const action of actions) {
      outcomes.push(arrive(action));
      await new Promise((resolve) => setTimeout(resolve, 60));
    }
    release();
    await busy.end;
    return Promise.all(outcomes);
  }
  return { test, servers, together };
}

/** The actions really start together: nobody knows which one comes first. */
export async function atOnce(...actions: (() => Promise<unknown>)[]): Promise<string[]> {
  return (await Promise.all(actions.map(arrive))).sort();
}

async function arrive(action: () => Promise<unknown>): Promise<string> {
  try {
    await action();
    return 'done';
  } catch (error) {
    return (error as { code?: string }).code ?? String(error);
  }
}
