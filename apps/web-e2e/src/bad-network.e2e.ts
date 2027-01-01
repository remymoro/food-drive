import { expect, type Page, test } from '@playwright/test';
import { NORTH, PASSWORD } from './accounts.js';

/** More than the website accepts to wait. */
const TOO_LONG = 16_000;

async function signIn(page: Page): Promise<void> {
  await page.getByLabel('Identifiant').fill(NORTH);
  await page.getByLabel('Mot de passe').fill(PASSWORD);
  await page.getByRole('button', { name: 'Se connecter' }).click();
}

/** The API receives nothing, and the browser is never told. */
const neverAnswer = (page: Page) => page.route('/api/session', () => {});

test('a server that stays silent does not keep the opening page waiting', async ({ page }) => {
  await page.clock.install();
  await neverAnswer(page);
  const asked = page.waitForRequest('/api/session');
  await page.goto('/');
  await asked;

  await page.clock.runFor(TOO_LONG);

  await expect(page.getByRole('heading', { name: 'Le serveur ne répond pas' })).toBeVisible();
});

test('a server that stays silent does not keep a sign-in waiting', async ({ page }) => {
  await page.clock.install();
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Se connecter' })).toBeVisible();
  await neverAnswer(page);
  const asked = page.waitForRequest('/api/session');
  await signIn(page);
  await asked;

  await page.clock.runFor(TOO_LONG);

  await expect(page.getByRole('alert')).toContainText('Le serveur ne répond pas');
  await expect(page.getByRole('button', { name: 'Se connecter' })).toBeVisible();
});

test('the network lost right after the sign-in does not ask for the password again', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Se connecter' })).toBeVisible();
  // The session opens, but the page cannot read it.
  await page.route('/api/session', (route) =>
    route.request().method() === 'GET' ? route.abort() : route.continue(),
  );
  await signIn(page);
  await expect(page.getByRole('heading', { name: 'Le serveur ne répond pas' })).toBeVisible();

  await page.unroute('/api/session');
  await page.getByRole('button', { name: 'Réessayer' }).click();

  await expect(page).toHaveURL('/centre');
  await expect(page.getByText(`Connecté : ${NORTH}`)).toBeVisible();
});

test('a browser that refuses the cookie is told so', async ({ page }) => {
  await page.goto('/');
  await page.route('/api/session', async (route) => {
    const response = await route.fetch();
    const { 'set-cookie': _, ...headers } = response.headers();
    // route.fetch() keeps the cookie for the browser: it is taken away before the page goes on.
    await page.context().clearCookies();
    await route.fulfill({ response, headers });
  });
  await signIn(page);

  await expect(page.getByRole('alert')).toContainText('n’a pas gardé votre connexion');
});
