import { expect, test } from '@playwright/test';
import { NORTH, OFFICE } from './accounts.js';
import { checkAccessibility } from './check-accessibility.js';
import { signIn } from './sign-in.js';

test('administrator has no notification bell, and a center reads, marks as read, navigates, and recovers from errors', async ({
  page,
}) => {
  // 1. Administrator creates a dedicated future food drive and sees no center notification bell.
  await page.goto('/connexion');
  await signIn(page, OFFICE);
  await expect(page).toHaveURL('/admin');
  await expect(page.getByRole('button', { name: /Notifications/ })).toHaveCount(0);

  const driveName = 'Collecte notifications 2037';
  await page.getByRole('button', { name: 'Créer une collecte' }).click();
  await page.getByLabel('Nom de la collecte').fill(driveName);
  await page.getByLabel('Premier jour').fill('2037-10-01');
  await page.getByLabel('Dernier jour').fill('2037-10-03');
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await page.getByRole('button', { name: driveName, exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/collectes\/[^/]+$/);
  const foodDriveId = page.url().split('/').at(-1)!;
  await page.getByRole('button', { name: 'Se déconnecter' }).click();

  // 2. Center opens notifications on a 375px phone screen: recovers from a network error, uses Escape, marks as read, and opens the drive.
  let failRead = true;
  let readAt: string | undefined;
  let failMark = true;

  await page.route('/api/notifications', async (route) => {
    if (failRead) {
      await route.fulfill({ status: 503, body: '' });
      return;
    }
    await route.fulfill({
      status: 200,
      json: [
        {
          id: '45',
          type: 'food-drive-started',
          foodDriveId,
          foodDriveName: driveName,
          at: '2037-10-01T08:00:00.000Z',
          ...(readAt !== undefined && { readAt }),
        },
      ],
    });
  });
  await page.route('/api/notifications/45/read', async (route) => {
    if (failMark) {
      await route.fulfill({ status: 503, body: '' });
      return;
    }
    readAt ??= '2037-10-01T08:05:00.000Z';
    await route.fulfill({ status: 204, body: '' });
  });

  await page.setViewportSize({ width: 375, height: 812 });
  await signIn(page, NORTH);

  const bell = page.getByRole('button', { name: /Notifications/ });
  await bell.click();
  const panel = page.getByRole('region', { name: 'Notifications', exact: true });
  await expect(panel.getByRole('alert')).toContainText('Impossible de charger les notifications.');
  await checkAccessibility(page);

  failRead = false;
  await panel.getByRole('button', { name: 'Réessayer les notifications' }).click();
  const row = panel.locator('li', { hasText: driveName });
  await expect(row).toContainText(`La collecte « ${driveName} » a démarré.`);
  await expect(row).toContainText('Non lue');
  await expect(bell).toContainText('1 non lue');
  await checkAccessibility(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );

  // Escape closes the panel and restores focus to the bell.
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await expect(bell).toBeFocused();

  // Reopen, mark as read, reload, and navigate to the food drive.
  await bell.click();
  await expect(panel.getByRole('heading', { name: 'Notifications' })).toBeFocused();
  await row.getByRole('button', { name: 'Ouvrir la collecte' }).click();
  await expect(page).toHaveURL(`/centre/collectes/${foodDriveId}`);
  await expect(panel).toHaveCount(0);
  await expect(page.getByText('Impossible d’enregistrer la lecture de cette notification. Réessayez.')).toBeVisible();
  await expect(bell).toContainText('1 non lue');
  failMark = false;
  await page.getByRole('button', { name: 'Réessayer la lecture' }).click();
  await expect(page.getByRole('button', { name: 'Réessayer la lecture' })).toHaveCount(0);
  await expect(bell).not.toContainText('non lue');

  await page.reload();
  await expect(bell).not.toContainText('non lue');
  await bell.click();
  const reloadedRow = page.getByRole('region', { name: 'Notifications', exact: true }).locator('li', {
    hasText: driveName,
  });
  await expect(reloadedRow).toContainText('Lue');
  await reloadedRow.getByRole('button', { name: 'Ouvrir la collecte' }).click();
  await expect(page).toHaveURL(`/centre/collectes/${foodDriveId}`);
  await expect(page.getByRole('heading', { name: `Mes magasins — ${driveName}` })).toBeVisible();
});
