import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { useTwoCenters } from '../testing/two-centers.js';

const { context, send } = useTwoCenters();
const DRIVE = '/api/food-drives/drive';
const DONE = [204, ''];
const refused = (status: number, code: string) => [status, JSON.stringify({ code })];

/** The food drive runs: store-north and store-south have one weighing each, silent-north none. */
beforeEach(() =>
  context.test.query(`
    DELETE FROM food_drive.weighing_line USING food_drive.weighing
      WHERE weighing_id = id AND store_id = 'silent-north';
    DELETE FROM food_drive.weighing WHERE store_id = 'silent-north';
    DELETE FROM food_drive.participation_event WHERE store_id = 'silent-north';
    DELETE FROM food_drive.store_participation WHERE store_id = 'silent-north'`),
);

const act = (action: string, store = 'silent-north', body: unknown = { reason: 'Forgotten' }) =>
  send('admin', 'POST', `${DRIVE}/stores/${store}/${action}`, body);
const weigh = () =>
  send('north', 'PUT', `${DRIVE}/stores/silent-north/weighings/${randomUUID()}`, {
    lines: [{ productId: 'rice', kilograms: 4 }],
  });
const history = () =>
  context.test.query(`SELECT type, reason, by FROM food_drive.participation_event
    WHERE store_id = 'silent-north' ORDER BY position`);

describe('a store forgotten before the start', () => {
  it('can be weighed once the administrator added it', async () => {
    expect(await weigh()).toEqual(refused(422, 'store-not-participating'));

    expect(await act('addition')).toEqual(DONE);

    expect((await weigh())[0]).toBe(200);
    expect(await history()).toEqual([{ type: 'added', reason: 'Forgotten', by: 'account-1' }]);
  });

  it.each([
    ['no reason', 'silent-north', {}, 400, 'request-invalid'],
    ['an empty reason', 'silent-north', { reason: ' ' }, 422, 'reason-required'],
    ['one field too many', 'silent-north', { reason: 'x', by: 'north' }, 400, 'request-invalid'],
    ['an unknown store', 'nowhere', { reason: 'x' }, 404, 'store-not-found'],
    ['a store already in', 'store-north', { reason: 'x' }, 422, 'store-already-participating'],
  ])('is not added with %s', async (_, store, body, status, code) => {
    expect(await act('addition', store, body)).toEqual(refused(status, code));
    expect(await history()).toEqual([]);
  });
});

describe('a store that leaves after the start', () => {
  const leave = (store?: string, body: unknown = { reason: 'Closed for works' }) =>
    act('removal', store, body);

  it('can no longer be weighed, and its history stays', async () => {
    await act('addition');

    expect(await leave()).toEqual(DONE);

    expect(await weigh()).toEqual(refused(422, 'store-not-participating'));
    expect(await history()).toEqual([
      { type: 'added', reason: 'Forgotten', by: 'account-1' },
      { type: 'removed', reason: 'Closed for works', by: 'account-1' },
    ]);
  });

  it('stays from its very first weighing', async () => {
    await act('addition');
    await weigh();

    expect(await leave()).toEqual(refused(422, 'store-with-weighing'));
    expect(await history()).toHaveLength(1);
  });

  it.each([
    ['no reason', 'silent-north', {}, 400, 'request-invalid'],
    ['a store that is not in', 'silent-north', { reason: 'x' }, 422, 'store-not-participating'],
    ['a store of this food drive with a weighing', 'store-south', { reason: 'x' }, 422, 'store-with-weighing'],
  ])('is not removed with %s', async (_, store, body, status, code) => {
    expect(await leave(store, body)).toEqual(refused(status, code));
  });
});
