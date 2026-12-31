import { describe, expect, it } from 'vitest';
import { FinishFoodDrive } from './index.js';
import { surveySetup } from './testing/index.js';

async function setup(status: 'preparation' | 'running' | 'finished') {
  const { foodDrives } = await surveySetup({ status });
  const finish = new FinishFoodDrive(foodDrives);
  const saved = async () => (await foodDrives.findById('drive-2027'))?.status;
  return { finish, saved };
}

describe('FinishFoodDrive', () => {
  it('finishes a running food drive', async () => {
    const { finish, saved } = await setup('running');

    await finish.execute('drive-2027');

    expect(await saved()).toBe('finished');
  });

  it.each(['preparation', 'finished'] as const)(
    'refuses a food drive in %s',
    async (status) => {
      const { finish, saved } = await setup(status);

      await expect(finish.execute('drive-2027')).rejects.toMatchObject({
        code: 'food-drive-not-running',
      });
      expect(await saved()).toBe(status);
    },
  );

  it('refuses an unknown food drive', async () => {
    const { finish } = await setup('running');

    await expect(finish.execute('unknown')).rejects.toMatchObject({
      code: 'food-drive-not-found',
    });
  });
});
