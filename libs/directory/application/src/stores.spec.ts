import { Center, Store } from '@food-drive/directory-domain';
import { SequentialIds } from '@food-drive/shared-application/testing';
import { describe, expect, it } from 'vitest';
import { wireDirectory } from './index.js';
import {
  InMemoryCenterRepository,
  InMemoryStoreRepository,
  NoDirectoryTransaction,
} from './testing/index.js';

const MARKET = {
  name: 'Marché',
  street: '18 rue du Four',
  postalCode: '00100',
  city: 'Ville-Basse',
  phone: '01 23 45 67 89',
  email: 'market@example.org',
};
const { street, postalCode, city } = MARKET;

/** There are two centers: north and south. */
async function setup() {
  const centers = new InMemoryCenterRepository();
  for (const id of ['north', 'south']) {
    await centers.save(Center.restore({ id, name: id }));
  }
  const stores = new InMemoryStoreRepository();
  const directory = wireDirectory({
    transaction: new NoDirectoryTransaction(),
    centers,
    stores,
    ids: new SequentialIds('store'),
  });
  return { ...directory, stores };
}

describe('CreateStore', () => {
  it('adds a store to a center', async () => {
    const { createStore, listStores } = await setup();

    const id = await createStore.execute({ ...MARKET, centerId: 'north' });

    expect(await listStores.execute()).toEqual([
      {
        id,
        centerId: 'north',
        name: 'Marché',
        address: { street, postalCode, city },
        phone: '01 23 45 67 89',
        email: 'market@example.org',
      },
    ]);
  });

  it('refuses an unknown center', async () => {
    const { createStore, listStores } = await setup();

    await expect(createStore.execute({ ...MARKET, centerId: 'west' })).rejects.toMatchObject({
      code: 'center-not-found',
    });
    expect(await listStores.execute()).toEqual([]);
  });
});

describe('EditStore', () => {
  it('corrects the details, empties the contacts, and keeps the center', async () => {
    const { createStore, editStore, listStores } = await setup();
    const storeId = await createStore.execute({ ...MARKET, centerId: 'north' });

    await editStore.execute({ ...MARKET, storeId, name: 'Marché du Four', phone: '', email: '' });

    expect(await listStores.execute()).toEqual([
      {
        id: storeId,
        centerId: 'north',
        name: 'Marché du Four',
        address: { street, postalCode, city },
      },
    ]);
  });

  it('refuses an unknown store', async () => {
    const { editStore } = await setup();

    await expect(editStore.execute({ ...MARKET, storeId: 'unknown' })).rejects.toMatchObject({
      code: 'store-not-found',
    });
  });
});

describe('a store that is already there', () => {
  it.each(['north', 'south'])('is not created again, for the center %s', async (centerId) => {
    const { createStore, listStores } = await setup();
    await createStore.execute({ ...MARKET, centerId: 'north' });

    await expect(
      createStore.execute({ ...MARKET, centerId, name: 'MARCHE', street: '18, Rue du Four' }),
    ).rejects.toMatchObject({ code: 'store-duplicate' });

    expect(await listStores.execute()).toHaveLength(1);
  });

  it('may have the same name at another address', async () => {
    const { createStore, listStores } = await setup();
    await createStore.execute({ ...MARKET, centerId: 'north' });

    await createStore.execute({ ...MARKET, centerId: 'north', street: '20 rue du Four' });

    expect(await listStores.execute()).toHaveLength(2);
  });

  it('does not lose its place to another one that is corrected', async () => {
    const { createStore, editStore, listStores } = await setup();
    await createStore.execute({ ...MARKET, centerId: 'north' });
    const storeId = await createStore.execute({ ...MARKET, centerId: 'south', name: 'Halle' });
    const before = await listStores.execute();

    await expect(editStore.execute({ ...MARKET, storeId })).rejects.toMatchObject({
      code: 'store-duplicate',
    });

    expect(await listStores.execute()).toEqual(before);
  });

  it('can be typed differently, and have its phone changed even when it was there twice', async () => {
    const { stores, editStore } = await setup();
    for (const id of ['one', 'two']) {
      await stores.save(Store.create({ ...MARKET, id, centerId: 'north' }));
    }

    await editStore.execute({ ...MARKET, storeId: 'one', name: 'MARCHÉ', phone: '' });

    expect((await stores.findById('one'))?.toSnapshot()).not.toHaveProperty('phone');
  });
});
