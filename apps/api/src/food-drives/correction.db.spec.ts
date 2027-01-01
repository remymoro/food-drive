import { beforeEach, describe, expect, it } from 'vitest';
import { useTwoCenters } from '../testing/two-centers.js';

const { context, send } = useTwoCenters();
const DONE = [204, ''];
const refused = (status: number, code: string) => [status, JSON.stringify({ code })];

/** Every test starts from a running food drive, where no center is done. */
beforeEach(async () => {
  await context.test.query(`
    DELETE FROM food_drive.center_progress_event WHERE type <> 'reopened' OR position > 0;
    TRUNCATE food_drive.closure_event, food_drive.notification;
    UPDATE food_drive.food_drive SET status = 'running', closure_requested = false`);
});

const act = (action: string, body?: unknown) =>
  send('admin', 'POST', `/api/food-drives/drive/${action}`, body);
const foodDrive = async () => JSON.parse((await send('north', 'GET', '/api/food-drives'))[1])[0];
const completedCenters = async () => {
  const [, text] = await send('admin', 'GET', '/api/food-drives/drive/centers');
  const centers = JSON.parse(text) as { id: string; completed: boolean }[];
  return centers.filter(({ completed }) => completed).map(({ id }) => id);
};

describe('a correction after the closure', () => {
  const close = async () => {
    await act('centers/north/force-completion');
    await act('centers/south/force-completion');
    await act('approve-closure');
  };
  const why = { reason: 'Forgotten parcels' };

  it('opens the food drive again, then only the center that needs it', async () => {
    await close();
    expect(await act('centers/north/reopen', why)).toEqual(refused(422, 'food-drive-not-running'));

    expect(await act('reopen', why)).toEqual(DONE);
    expect(await act('centers/north/reopen', why)).toEqual(DONE);

    expect(await foodDrive()).toMatchObject({ status: 'correcting', closureRequested: false });
    expect(await completedCenters()).toEqual(['south']);
    expect(
      await context.test.query(`
        SELECT reason, by FROM food_drive.closure_event WHERE type = 'reopened'
        UNION ALL SELECT reason, by FROM food_drive.center_progress_event WHERE position = 2`),
    ).toEqual([
      { ...why, by: 'account-1' },
      { ...why, by: 'account-1' },
    ]);
  });

  it.each([
    ['no reason', undefined, 400, 'request-invalid'],
    ['a reason that is not a text', { reason: 12 }, 400, 'request-invalid'],
    ['more than a reason', { ...why, reopenedBy: 'north' }, 400, 'request-invalid'],
    ['an empty reason', { reason: '  ' }, 422, 'reason-required'],
  ])('is refused with %s', async (_, body, status, code) => {
    await close();

    for (const action of ['reopen', 'centers/north/reopen']) {
      const answer = await act(action, body);
      // The food drive is still closed: a center cannot open again before it.
      const expected = action === 'reopen' || status === 400 ? code : 'food-drive-not-running';
      expect(answer).toEqual(refused(status, expected));
    }
    expect(await foodDrive()).toMatchObject({ status: 'finished' });
  });
});
