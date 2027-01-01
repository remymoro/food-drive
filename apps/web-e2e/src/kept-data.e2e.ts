import { expect, test } from '@playwright/test';
import { NORTH } from './accounts.js';
import { checkAccessibility } from './check-accessibility.js';
import { signIn } from './sign-in.js';

test('anybody reads what is kept before typing anything, even without the API', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Quelles données sont conservées ?' }).click();
  await expect(page).toHaveURL('/donnees-conservees');
  await checkAccessibility(page);

  await page.route('/api/**', (route) => route.abort());
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Les données conservées' })).toBeVisible();
  await page.unroute('/api/**');

  await page.getByRole('link', { name: 'Retour' }).click();
  await expect(page).toHaveURL('/connexion');
});

test('the page tells the truth about the session', async ({ page }) => {
  await page.goto('/donnees-conservees');
  await expect(page.getByText('12 heures au plus')).toBeVisible();
  await page.goto('/');
  await signIn(page, NORTH);
  await expect(page).toHaveURL('/centre');

  const cookies = await page.context().cookies();
  expect(cookies).toHaveLength(1);
  const hours = ((cookies[0]?.expires ?? 0) - Date.now() / 1000) / 3600;
  expect(hours).toBeCloseTo(12, 1);

  // From its space too, and back.
  await page.getByRole('link', { name: 'Données conservées' }).click();
  await page.getByRole('link', { name: 'Retour' }).click();
  await expect(page).toHaveURL('/centre');
});
