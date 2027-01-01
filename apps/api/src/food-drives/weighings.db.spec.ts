import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { useTwoCenters } from '../testing/two-centers.js';

const { context, send } = useTwoCenters();
const DONE = [204, ''];
const refused = (status: number, code: string) => [status, JSON.stringify({ code })];
const RICE = [{ productFamilyId: 'rice', kilograms: 12.3 }];

/** Every test starts from one weighing of 5 kg in each store, and no center done. */
beforeEach(async () => {
  await context.test.query(`
    DELETE FROM food_drive.weighing_line WHERE weighing_id NOT LIKE 'weighing-%';
    DELETE FROM food_drive.weighing WHERE id NOT LIKE 'weighing-%';
    UPDATE food_drive.weighing SET cancel_reason = NULL, cancelled_by = NULL, cancelled_at = NULL;
    DELETE FROM food_drive.center_progress_event WHERE position > 0;
    UPDATE food_drive.food_drive SET closure_requested = false`);
});

const STORE = '/api/food-drives/drive/stores/store-north/weighings';
const weigh = (id: string, body: unknown = { lines: RICE }, login: 'north' | 'south' = 'north') =>
  send(login, 'PUT', `${STORE}/${id}`, body);
const cancel = (id: string, login: 'north' | 'admin' = 'north') =>
  send(login, 'POST', `/api/weighings/${id}/cancel`, { reason: 'Weighed twice' });
const complete = (login: 'north' | 'south', body?: unknown) =>
  send(login, 'POST', '/api/food-drives/drive/complete', body);
const store = async () =>
  JSON.parse((await send('north', 'GET', '/api/food-drives/drive/stores'))[1])[0];

describe('a center', () => {
  it('weighs for its store: each line is rounded up, and the total follows', async () => {
    expect(await weigh(randomUUID())).toEqual([200, '{"number":2}']);

    expect(await store()).toMatchObject({ weighings: 2, kilograms: 18 });
  });

  it('can send the same weighing again when the answer was lost', async () => {
    const id = randomUUID();
    const answers = await Promise.all([weigh(id), weigh(id), weigh(id)]);

    expect(answers).toEqual(Array.from({ length: 3 }, () => [200, '{"number":2}']));
    expect(await store()).toMatchObject({ weighings: 2 });
  });

  it('cannot change a weighing by sending something else with its id', async () => {
    const id = randomUUID();
    await weigh(id);

    expect(await weigh(id, { lines: [{ productFamilyId: 'rice', kilograms: 1 }] })).toEqual(
      refused(422, 'weighing-already-recorded'),
    );
    expect(await store()).toMatchObject({ kilograms: 18 });
  });

  it('cancels its weighing: it stays visible but no longer counts', async () => {
    const id = randomUUID();
    await weigh(id);

    expect(await cancel(id)).toEqual(DONE);

    expect(await store()).toMatchObject({ weighings: 1, kilograms: 5 });
    const [, list] = await send('north', 'GET', STORE);
    expect(JSON.parse(list)[1]).toMatchObject({ id, cancellation: { reason: 'Weighed twice' } });
    expect(await cancel(id)).toEqual(refused(422, 'weighing-already-cancelled'));
    expect(await cancel(randomUUID())).toEqual(refused(404, 'weighing-not-found'));
  });

  it('says it is done: it cannot weigh nor cancel any more, the other one can', async () => {
    expect(await complete('north')).toEqual(DONE);

    expect(await weigh(randomUUID())).toEqual(refused(422, 'center-entry-completed'));
    expect(await cancel('weighing-north')).toEqual(refused(422, 'center-entry-completed'));
    const south = STORE.replace('north', 'south');
    expect((await send('south', 'PUT', `${south}/${randomUUID()}`, { lines: RICE }))[0]).toBe(200);
  });

  it('must say why when it is done without any weighing', async () => {
    await cancel('weighing-north');

    expect(await complete('north', {})).toEqual(refused(422, 'reason-required'));
    expect(await complete('north', { reason: 'The store was closed' })).toEqual(DONE);
  });

  it('is not done because it sent a list instead of a reason', async () => {
    expect(await complete('north', [])).toEqual(refused(400, 'request-invalid'));

    expect((await weigh(randomUUID()))[0]).toBe(200);
  });

  it('asks for the closure when it is the last one', async () => {
    await complete('north');
    await complete('south');

    const [, drives] = await send('north', 'GET', '/api/food-drives');
    expect(JSON.parse(drives)[0]).toMatchObject({ closureRequested: true });
  });
});

it('lets the administrator cancel the weighing of a center', async () => {
  expect(await cancel('weighing-north', 'admin')).toEqual(DONE);
});

it('signs with the account of the session', async () => {
  const id = randomUUID();
  await weigh(id);
  await cancel(id, 'admin');
  await complete('north');

  expect(
    await context.test.query(`
      SELECT recorded_by, cancelled_by,
        (SELECT by FROM food_drive.center_progress_event WHERE type = 'completed') AS completed_by
      FROM food_drive.weighing WHERE id = '${id}'`),
  ).toEqual([{ recorded_by: 'account-2', cancelled_by: 'account-1', completed_by: 'account-2' }]);
});

describe('a weighing that cannot be read', () => {
  const [line] = RICE;
  it.each([
    ['null', null],
    ['a list', RICE],
    ['no line field', {}],
    ['lines that are not a list', { lines: line }],
    ['a weight that is a text', { lines: [{ ...line, kilograms: '12' }] }],
    ['a line without a weight', { lines: [{ productFamilyId: 'rice' }] }],
    ['a line that is null', { lines: [null] }],
    ['one field too many in a line', { lines: [{ ...line, note: 'Dupont' }] }],
    ['the name of a center', { lines: RICE, centerId: 'north' }],
    ['the character zero in a product', { lines: [{ ...line, productFamilyId: 'ri\0ce' }] }],
  ])('is refused: %s', async (_, body) => {
    expect(await weigh(randomUUID(), body)).toEqual(refused(400, 'request-invalid'));
  });

  it.each(['1', 'Dupont', `${randomUUID()}-`])('is refused with the id %j', async (id) => {
    expect(await weigh(id)).toEqual(refused(400, 'request-invalid'));
  });

  it.each([
    ['no line', [], 'weighing-without-line'],
    ['0 kg', [{ ...line, kilograms: 0 }], 'weight-out-of-range'],
    ['2001 kg', [{ ...line, kilograms: 2001 }], 'weight-out-of-range'],
  ])('is refused by the rules with %s', async (_, lines, code) => {
    expect(await weigh(randomUUID(), { lines })).toEqual(refused(422, code));
  });
});

/** PostgreSQL has no room for this character: it must not look like a crash. */
it('refuses the character zero instead of crashing', async () => {
  const invalid = refused(400, 'request-invalid');

  expect(await send('north', 'GET', '/api/food-drives/dri%00ve/stores')).toEqual(invalid);
  expect(
    await send('north', 'POST', '/api/weighings/weighing-north/cancel', { reason: 'a\0b' }),
  ).toEqual(invalid);
});
