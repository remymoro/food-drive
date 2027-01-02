import { Center } from '@food-drive/directory-domain';
import { SequentialIds } from '@food-drive/shared-application/testing';
import { describe, expect, it } from 'vitest';
import { wireDirectory } from './index.js';
import {
  InMemoryCenterRepository,
  InMemoryStoreRepository,
  NoDirectoryTransaction,
} from './testing/index.js';

const NORTH = {
  name: 'Centre Nord',
  street: '3 place de la Halle',
  postalCode: '00100',
  city: 'Ville-Basse',
  phone: '01 23 45 67 89',
  email: 'north@example.org',
};
const { street, postalCode, city } = NORTH;
const ELSEWHERE = { ...NORTH, street: '9 rue du Four' };

function setup() {
  const centers = new InMemoryCenterRepository();
  const directory = wireDirectory({
    transaction: new NoDirectoryTransaction(),
    centers,
    stores: new InMemoryStoreRepository(),
    ids: new SequentialIds('center'),
  });
  return { ...directory, centers };
}

describe('CreateCenter', () => {
  it('adds a center with its address and its contacts', async () => {
    const { createCenter, listCenters } = setup();

    const id = await createCenter.execute(NORTH);

    expect(await listCenters.execute()).toEqual([
      {
        id,
        name: 'Centre Nord',
        address: { street, postalCode, city },
        phone: '01 23 45 67 89',
        email: 'north@example.org',
      },
    ]);
  });

  it('refuses a center that is already at this address', async () => {
    const { createCenter, listCenters } = setup();
    await createCenter.execute(NORTH);

    await expect(
      createCenter.execute({ ...NORTH, name: 'CENTRE NORD', street: '3, pl. de la Halle' }),
    ).rejects.toMatchObject({ code: 'center-duplicate' });

    expect(await listCenters.execute()).toHaveLength(1);
  });

  it('accepts the same name somewhere else', async () => {
    const { createCenter, listCenters } = setup();
    await createCenter.execute(NORTH);

    await createCenter.execute(ELSEWHERE);

    expect(await listCenters.execute()).toHaveLength(2);
  });
});

describe('EditCenter', () => {
  it('changes the details, and really removes the contacts that were emptied', async () => {
    const { createCenter, editCenter, listCenters } = setup();
    const centerId = await createCenter.execute(NORTH);

    await editCenter.execute({ ...NORTH, centerId, name: 'Centre du Nord', phone: '', email: ' ' });

    expect(await listCenters.execute()).toEqual([
      { id: centerId, name: 'Centre du Nord', address: { street, postalCode, city } },
    ]);
  });

  it('can type the same center differently', async () => {
    const { createCenter, editCenter } = setup();
    const centerId = await createCenter.execute(NORTH);

    await expect(
      editCenter.execute({ ...NORTH, centerId, name: 'CENTRE NORD' }),
    ).resolves.toBeUndefined();
  });

  it('cannot take the place of another center, and then changes nothing', async () => {
    const { createCenter, editCenter, listCenters } = setup();
    await createCenter.execute(NORTH);
    const centerId = await createCenter.execute(ELSEWHERE);
    const before = await listCenters.execute();

    await expect(editCenter.execute({ ...NORTH, centerId })).rejects.toMatchObject({
      code: 'center-duplicate',
    });

    expect(await listCenters.execute()).toEqual(before);
  });

  it('still changes the phone of two centers that were already the same', async () => {
    const { centers, editCenter } = setup();
    for (const id of ['one', 'two']) {
      await centers.save(Center.create({ ...NORTH, id }));
    }

    await editCenter.execute({ ...NORTH, centerId: 'one', phone: '09 87 65 43 21' });

    expect((await centers.findById('one'))?.toSnapshot().phone).toBe('09 87 65 43 21');
  });

  it('gives its address to a center that had none', async () => {
    const { centers, editCenter, listCenters } = setup();
    await centers.save(Center.restore({ id: 'old', name: 'Centre Nord' }));

    await editCenter.execute({ ...NORTH, centerId: 'old' });

    expect(await listCenters.execute()).toMatchObject([{ address: { street } }]);
  });

  it('refuses an unknown center', async () => {
    await expect(
      setup().editCenter.execute({ ...NORTH, centerId: 'unknown' }),
    ).rejects.toMatchObject({ code: 'center-not-found' });
  });
});
