import { type FoodDriveCatalogRepository, wireApplication } from '@food-drive/food-drive-application';
import type { Clock } from '@food-drive/shared-application';
import { FixedClock, SequentialIds } from '@food-drive/shared-application/testing';
import { type Database, openDatabase } from '@food-drive/shared-infrastructure';
import { afterAll, beforeAll, beforeEach } from 'vitest';
import { prismaAdapters, PrismaFoodDriveTransaction } from '../index.js';
import { freezeCatalogs, useFoodDriveDatabase } from './food-drive-database.js';

/** The application on PostgreSQL. */
export function serverOn(database: Database, clock: Clock, catalogs?: FoodDriveCatalogRepository) {
  const adapters = {
    ...prismaAdapters(database, new SequentialIds('drive'), clock),
    ...(catalogs && { catalogs }),
  };
  return { ...adapters, ...wireApplication(adapters) };
}

/**
 * Two servers on one database. north has market and corner, south has plaza, east
 * has shop. Both food drives have their catalog: one product, rice.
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
      INSERT INTO directory.store (id, name, center_id, street, postal_code, city) VALUES
        ('market', 'Market', 'north', '1 Main Street', '00100', 'Lowtown'),
        ('corner', 'Corner', 'north', '2 Main Street', '00100', 'Lowtown'),
        ('plaza', 'Plaza', 'south', '3 Main Street', '00100', 'Lowtown'),
        ('shop', 'Shop', 'east', '4 Main Street', '00100', 'Lowtown');
      INSERT INTO directory.product_family (id, name) VALUES ('starches', 'Rice');
      INSERT INTO directory.product (id, code, name, product_family_id)
        VALUES ('rice', 'D000214', 'Long rice', 'starches');`);
  });
  beforeEach(() => freezeCatalogs(test.current));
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
