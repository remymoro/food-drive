import { expect, test } from '@playwright/test';
import { NORTH, OFFICE, PASSWORD } from './accounts.js';
import { checkAccessibility } from './check-accessibility.js';

for (const { login, space, title, other } of [
  { login: OFFICE, space: '/admin', title: 'Administration', other: '/centre' },
  { login: NORTH, space: '/centre', title: 'Mon centre', other: '/admin' },
]) {
  test(`${login} arrives in ${space}, and stays there`, async ({ page }) => {
    await page.goto(space);
    await expect(page).toHaveURL('/connexion');
    await page.getByLabel('Identifiant').fill(login);
    await page.getByLabel('Mot de passe').fill(PASSWORD);
    await page.getByRole('button', { name: 'Se connecter' }).click();
    await expect(page).toHaveURL(space);
    await expect(page.getByRole('heading', { name: title })).toBeVisible();
    await checkAccessibility(page);

    await page.reload();
    await expect(page.getByText(`Connecté : ${login}`)).toBeVisible();

    for (const address of [other, '/connexion', '/']) {
      await page.goto(address);
      await expect(page).toHaveURL(space);
    }
  });
}

test('a server that does not answer is not a sign-out', async ({ page }) => {
  await page.route('/api/session', (route) => route.abort());
  await page.goto('/connexion');
  await expect(page.getByRole('heading', { name: 'Le serveur ne répond pas' })).toBeVisible();
  await expect(page).toHaveURL('/connexion');
  await checkAccessibility(page);

  await page.unroute('/api/session');
  await page.getByRole('button', { name: 'Réessayer' }).click();

  await expect(page.getByRole('button', { name: 'Se connecter' })).toBeVisible();
});
