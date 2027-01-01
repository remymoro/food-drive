import { describe, expect, it } from 'vitest';
import { ListProductsBeforeStart } from '../index.js';
import { surveySetup } from '../testing/index.js';

async function setup(status?: 'running' | 'finished' | 'correcting') {
  const { foodDrives, directory } = await surveySetup(status && { status });
  return { directory, list: new ListProductsBeforeStart(foodDrives, directory) };
}

describe('ListProductsBeforeStart', () => {
  it('gives the products of the directory with their names, by code', async () => {
    const { directory, list } = await setup();
    directory.changeProduct({ id: 'other', code: 'A9', familyId: 'canned' });

    expect(await list.execute('drive-2027')).toEqual([
      { id: 'other', code: 'A9', name: 'other', productFamilyId: 'canned' },
      { id: 'beans', code: 'B1', name: 'Beans', productFamilyId: 'canned' },
      { id: 'pasta', code: 'P1', name: 'Pasta', productFamilyId: 'starches' },
    ]);
  });

  it('says so with an empty list when there is none yet', async () => {
    const { directory, list } = await setup();
    directory.products = async () => [];

    expect(await list.execute('drive-2027')).toEqual([]);
  });

  it.each(['running', 'finished', 'correcting'] as const)(
    'is over once the food drive started: %s',
    async (status) => {
      const { list } = await setup(status);

      await expect(list.execute('drive-2027')).rejects.toMatchObject({
        code: 'food-drive-not-in-preparation',
      });
    },
  );

  it('refuses an unknown food drive', async () => {
    const { list } = await setup();

    await expect(list.execute('unknown')).rejects.toMatchObject({ code: 'food-drive-not-found' });
  });
});
