import { describe, expect, it } from 'vitest';
import { RemindCenter } from '../index.js';
import { InMemoryNotificationRepository, surveySetup } from '../testing/index.js';

const command = { foodDriveId: 'drive-2027', centerId: 'center-1' };
const reminder = {
  ...command,
  type: 'store-list-awaited',
  at: '2027-01-12T10:00:00.000Z',
} as const;

async function setup(options?: Parameters<typeof surveySetup>[0]) {
  const { transaction, foodDrives, validations, directory, clock } = await surveySetup(options);
  const notifications = new InMemoryNotificationRepository();
  const remind = new RemindCenter(
    transaction,
    foodDrives,
    validations,
    notifications,
    directory,
    clock,
  );
  return { validations, notifications, clock, remind };
}

describe('RemindCenter', () => {
  it('tells this center, and no other one, that its list is awaited', async () => {
    const { notifications, remind } = await setup();

    await remind.execute(command);

    expect(notifications.all()).toEqual([reminder]);
  });

  it('waits until the last reminder is read, then can remind again', async () => {
    const { notifications, clock, remind } = await setup();
    await remind.execute(command);

    await expect(remind.execute(command)).rejects.toMatchObject({ code: 'reminder-not-read' });
    await remind.execute({ ...command, centerId: 'center-2' });
    expect(notifications.all()).toHaveLength(2);

    await notifications.markRead({ id: '1', centerId: 'center-1', at: clock.now() });
    await remind.execute(command);
    expect(notifications.all()).toHaveLength(3);
  });

  it('is not stopped by another notification that nobody read', async () => {
    const { notifications, remind } = await setup();
    await notifications.add({ ...reminder, type: 'food-drive-started' });
    await notifications.add({ ...reminder, foodDriveId: 'drive-2026' });

    await remind.execute(command);

    expect(notifications.all()).toHaveLength(3);
  });

  it('leaves a center alone once its list is validated', async () => {
    const { validations, notifications, clock, remind } = await setup();
    const signature = { by: 'manager-1', at: clock.now().toISOString() };
    await validations.save({ ...command, signature });

    await expect(remind.execute(command)).rejects.toMatchObject({
      code: 'store-list-already-validated',
    });
    expect(notifications.all()).toEqual([]);
  });

  it('is only possible during the preparation', async () => {
    const { remind } = await setup({ status: 'running' });

    await expect(remind.execute(command)).rejects.toMatchObject({
      code: 'food-drive-not-in-preparation',
    });
  });

  it('refuses an unknown center', async () => {
    const { remind } = await setup();

    await expect(remind.execute({ ...command, centerId: 'unknown' })).rejects.toMatchObject({
      code: 'center-not-found',
    });
  });
});
