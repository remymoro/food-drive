import { expect, test } from '@playwright/test';
import { OFFICE, NORTH } from './accounts.js';
import { checkAccessibility } from './check-accessibility.js';
import { signIn } from './sign-in.js';

test('the administrator creates, edits and follows a food drive with the real API', async ({ page }) => {
  await page.goto('/connexion');
  await signIn(page, OFFICE);
  await page.getByRole('button', { name: 'Créer une collecte' }).click();
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(page.getByLabel('Nom de la collecte')).toBeFocused();
  await checkAccessibility(page);
  const name = 'Browser autumn collection';
  await page.getByLabel('Nom de la collecte').fill(name);
  await page.getByLabel('Premier jour').fill('2028-10-01');
  await page.getByLabel('Dernier jour').fill('2028-09-30');
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Collectes', exact: true }).getByRole('alert')).toContainText('Le dernier jour doit être après le premier jour');
  await expect(page.getByLabel('Nom de la collecte')).toHaveValue(name);
  await page.getByLabel('Dernier jour').fill('2028-10-03');
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(page.getByText('Collecte enregistrée.', { exact: true })).toBeVisible();
  await expect(page.getByText('Du 01/10/2028 au 03/10/2028', { exact: true })).toBeVisible();
  await page.getByRole('button', { name, exact: true }).click();
  await expect(page.getByRole('heading', { name: `${name} — suivi des centres` })).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/collectes\/[^/]+$/);
  const selectedAddress = page.url();
  await expect(page.getByText('Liste non validée').first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Recensement des magasins' })).toBeVisible();
  await checkAccessibility(page);
  await page.getByRole('button', { name: 'Modifier la collecte' }).click();
  await expect(page.getByLabel('Nom de la collecte')).toHaveValue(name);
  await page.getByLabel('Nom de la collecte').fill(`${name} updated`);
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(page.getByRole('button', { name: `${name} updated`, exact: true })).toBeVisible();
  await page.reload();
  await expect(page).toHaveURL(selectedAddress);
  await expect(page.getByRole('heading', { name: `${name} updated — suivi des centres` })).toBeVisible();
  await expect(page.getByRole('button', { name: `${name} updated`, exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Créer une collecte' }).click();
  await expect(page.getByLabel('Nom de la collecte')).toHaveValue('');
  await expect(page).toHaveURL('/admin');
  await page.getByRole('button', { name: 'Annuler', exact: true }).click();
  await page.goto(selectedAddress);
  await expect(page.getByRole('heading', { name: `${name} updated — suivi des centres` })).toBeVisible();
  await page.setViewportSize({ width: 375, height: 812 });
  await checkAccessibility(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('a center cannot open the administrator collections', async ({ page }) => {
  await page.goto('/connexion');
  await signIn(page, NORTH);
  await expect(page).toHaveURL('/centre');
  await page.goto('/admin');
  await expect(page).toHaveURL('/centre');
  await expect(page.getByRole('button', { name: 'Créer une collecte' })).toHaveCount(0);
});

test('a failed collection read can be retried without signing in again', async ({ page }) => {
  await page.route('/api/food-drives', route => route.abort());
  await page.goto('/connexion');
  await signIn(page, OFFICE);
  await expect(page.getByText('Impossible de charger les collectes.')).toBeVisible();
  await checkAccessibility(page);
  await page.unroute('/api/food-drives');
  await page.getByRole('button', { name: 'Réessayer', exact: true }).click();
  await expect(page.getByText('Impossible de charger les collectes.')).toHaveCount(0);
  await expect(page.getByText(`Connecté : ${OFFICE}`)).toBeVisible();
});

test('navigation keeps an edit form open and long names stay within the grid at every width', async ({ page }) => {
  await page.goto('/connexion');
  await signIn(page, OFFICE);
  await page.getByRole('button', { name: 'Créer une collecte' }).click();
  const longName = 'CollecteAlimentaireExceptionnelleDeFinDAnneePourLesCentresDuDepartement2035';
  await page.getByLabel('Nom de la collecte').fill(longName);
  await page.getByLabel('Premier jour').fill('2035-10-01');
  await page.getByLabel('Dernier jour').fill('2035-10-03');
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await page.getByRole('button', { name: longName, exact: true }).click();

  await page.getByRole('button', { name: 'Modifier la collecte' }).click();
  await page.getByLabel('Nom de la collecte').fill(`${longName}-modifiee`);
  const collectesLink = page.getByRole('navigation', { name: 'Navigation de l’administration' }).getByRole('link', { name: 'Collectes' });
  await expect(collectesLink).toHaveAttribute('aria-disabled', 'true');
  await collectesLink.click({ force: true });
  await expect(page.getByLabel('Nom de la collecte')).toHaveValue(`${longName}-modifiee`);
  await page.getByRole('button', { name: 'Annuler', exact: true }).click();

  for (const width of [375, 768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 812 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
  }
});
