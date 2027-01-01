import { expect, test } from '@playwright/test';
import { NORTH, OFFICE } from './accounts.js';
import { signIn } from './sign-in.js';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await signIn(page, NORTH);
  await expect(page).toHaveURL('/centre');
});

test('after signing out, nothing is left: not even by going back', async ({ page }) => {
  const [{ value: token = '' } = {}] = await page.context().cookies();
  // A second page, so that the browser keeps the first one in memory.
  await page.goto('/admin');
  await expect(page.getByText(`Connecté : ${NORTH}`)).toBeVisible();

  await page.getByRole('button', { name: 'Se déconnecter' }).click();
  await expect(page).toHaveURL('/connexion');
  await expect(page.getByText(NORTH)).toHaveCount(0);

  await page.evaluate(() => history.back());
  await expect(page.getByRole('button', { name: 'Se connecter' })).toBeVisible();
  await expect(page.getByText(NORTH)).toHaveCount(0);
  await expect(page).toHaveURL('/connexion');
  // Even somebody who copied the cookie is out.
  const answer = await page.request.get('/api/session', {
    headers: { cookie: `__Host-session=${token}` },
  });
  expect(answer.status()).toBe(401);
});

test('the other tabs leave together, and follow the next account', async ({ page, context }) => {
  const other = await context.newPage();
  await other.goto('/');
  await expect(other.getByText(`Connecté : ${NORTH}`)).toBeVisible();

  await page.getByRole('button', { name: 'Se déconnecter' }).click();
  await expect(other).toHaveURL('/connexion');

  await expect(page).toHaveURL('/connexion');
  await signIn(page, OFFICE);
  await expect(other.getByText(`Connecté : ${OFFICE}`)).toBeVisible();
  await expect(other).toHaveURL('/admin');
});

test('a sign-out that did not reach the server says so', async ({ page }) => {
  await page.route('/api/session', (route) => route.abort());

  await page.getByRole('button', { name: 'Se déconnecter' }).click();

  await expect(page.getByRole('alert')).toContainText('Vous êtes encore connecté');
  await expect(page).toHaveURL('/centre');
});
