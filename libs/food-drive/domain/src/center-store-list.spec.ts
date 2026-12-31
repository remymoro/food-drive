import { describe, expect, it } from 'vitest';
import { CenterStoreList, Signature } from './index.js';

const signature = Signature.create('manager-1', new Date('2027-01-12T10:00:00Z'));

describe('the stores of a center for a food drive', () => {
  it('have not answered at first', () => {
    const list = CenterStoreList.empty('drive-2027', 'center-1');

    expect(list.participationOf('store-1')).toBe('unanswered');
  });

  it.each([
    [true, 'participates'],
    [false, 'declines'],
  ])('answer %s: the store %s', (participates, expected) => {
    const list = CenterStoreList.empty('drive-2027', 'center-1');

    list.declare('store-1', participates, signature);

    expect(list.participationOf('store-1')).toBe(expected);
    expect(list.participationOf('store-2')).toBe('unanswered');
  });

  it('keep who gave the answer, and when', () => {
    const list = CenterStoreList.empty('drive-2027', 'center-1');

    list.declare('store-1', true, signature);

    expect(list.toSnapshot().answers).toEqual([
      {
        storeId: 'store-1',
        participates: true,
        signature: { by: 'manager-1', at: '2027-01-12T10:00:00.000Z' },
      },
    ]);
  });

  it('do not lose a first answer to a second one', () => {
    const list = CenterStoreList.empty('drive-2027', 'center-1');
    list.declare('store-1', true, signature);

    expect(() => list.declare('store-1', false, signature)).toThrow(
      expect.objectContaining({ code: 'store-already-answered' }),
    );
    expect(list.participationOf('store-1')).toBe('participates');
  });

  it('are reloaded exactly as they were stored', () => {
    const list = CenterStoreList.empty('drive-2027', 'center-1');
    list.declare('store-1', true, signature);
    list.declare('store-2', false, signature);

    expect(CenterStoreList.restore(list.toSnapshot()).toSnapshot()).toEqual(list.toSnapshot());
  });
});

describe('a signature', () => {
  it('needs an author', () => {
    expect(() => Signature.create(' ', new Date('2027-01-12T10:00:00Z'))).toThrow(
      expect.objectContaining({ code: 'signature-author-required' }),
    );
  });
});
