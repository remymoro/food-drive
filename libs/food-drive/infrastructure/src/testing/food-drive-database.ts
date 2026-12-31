import { FoodDrive } from '@food-drive/food-drive-domain';
import { createTestDatabase, type TestDatabase } from '@food-drive/shared-infrastructure/testing';
import { afterAll, beforeAll, beforeEach } from 'vitest';
import { PrismaFoodDriveRepository } from '../prisma-food-drive.repository.js';

/**
 * One database for the tests of a file. Before each test it only holds two food
 * drives: drive-2027 and drive-2028.
 */
export function useFoodDriveDatabase(): { current: TestDatabase } {
  const test = {} as { current: TestDatabase };
  beforeAll(async () => {
    test.current = await createTestDatabase();
  });
  beforeEach(async () => {
    await test.current.query('TRUNCATE food_drive.food_drive CASCADE');
    const foodDrives = new PrismaFoodDriveRepository(test.current.database);
    for (const year of [2027, 2028]) {
      await foodDrives.save(
        FoodDrive.restore({
          id: `drive-${year}`,
          name: `Collecte ${year}`,
          startDay: `${year}-02-05`,
          endDay: `${year}-03-15`,
          status: 'running',
        }),
      );
    }
  });
  afterAll(() => test.current.drop());
  return test;
}
