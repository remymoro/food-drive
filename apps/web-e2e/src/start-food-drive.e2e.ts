import { expect, test, type Page } from '@playwright/test';
import { NORTH, OFFICE } from './accounts.js';
import { checkAccessibility } from './check-accessibility.js';
import { signIn } from './sign-in.js';

/** The real API only starts a food drive from its first day, in Paris. */
function dayInParis(daysFromNow: number): string {
  const day = new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(day);
}

const card = (page: Page, name: string) =>
  page.locator('li', { has: page.locator('fd-store-identity', { hasText: name }) });

test('the administrator is told what is missing, reads the products, starts, then corrects the stores', async ({ page }) => {
  const name = 'Collecte qui démarre';
  await page.goto('/connexion');
  await signIn(page, OFFICE);
  await page.getByRole('button', { name: 'Créer une collecte' }).click();
  await page.getByLabel('Nom de la collecte').fill(name);
  await page.getByLabel('Premier jour').fill(dayInParis(0));
  await page.getByLabel('Dernier jour').fill(dayInParis(2));
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await page.getByRole('button', { name, exact: true }).click();

  const nextStep = page.getByRole('region', { name: 'Prochaine étape' });
  const start = page.getByRole('button', { name: 'Démarrer la collecte' });
  await expect(nextStep).toContainText('Il faut au moins un magasin participant pour démarrer.');
  await expect(start).toHaveCount(0);

  const market = card(page, 'Marché du Centre (démo)');
  await market.getByRole('button', { name: 'Corriger la réponse' }).click();
  await market.getByRole('button', { name: 'Participe', exact: true }).click();
  await market.getByLabel('Raison de la correction').fill('Réponse reçue par téléphone');
  await market.getByRole('button', { name: 'Enregistrer la correction' }).click();

  // Another center takes care of a store, for this food drive.
  const bridge = card(page, 'Supermarché du Pont (démo)');
  await bridge.getByRole('button', { name: 'Confier à un autre centre' }).click();
  await expect(bridge.getByLabel('Centre qui s’en occupe')).toBeFocused();
  await checkAccessibility(page);
  await bridge.getByLabel('Centre qui s’en occupe').selectOption('Centre Nord (démo)');
  await bridge.getByRole('button', { name: 'Confier le magasin' }).click();
  await expect(bridge.getByText('Magasin confié à Centre Nord (démo).')).toBeInViewport();
  await expect(bridge.locator('fd-store-identity')).toContainText('Centre Nord (démo)');

  await expect(nextStep).toContainText('3 centres n’ont pas validé leur liste');
  await page.setViewportSize({ width: 375, height: 812 });
  await start.click();
  const confirmation = page.getByRole('region', { name: `Démarrer la collecte « ${name} » ?` });
  await expect(confirmation.getByRole('heading')).toBeFocused();
  await expect(confirmation.getByText('Autres conserves (démo)')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Actualiser' })).toHaveCount(0);
  await checkAccessibility(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await confirmation.getByRole('button', { name: 'Annuler' }).click();
  await expect(start).toBeFocused();
  await start.click();
  await confirmation.getByRole('button', { name: 'Oui, démarrer' }).click();
  await expect(page.getByText('La collecte a démarré. Les centres peuvent peser.')).toBeInViewport();
  await expect(nextStep).toHaveCount(0);
  await expect(page.getByText('Saisies : Non terminées')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Corriger la réponse' })).toHaveCount(0);
  await checkAccessibility(page);

  // Still at 375 px: a forgotten store comes in, then leaves. The last one has to stay.
  const mill = card(page, 'Boutique du Moulin (démo)');
  await mill.getByRole('button', { name: 'Ajouter à la collecte' }).click();
  await mill.getByLabel('Raison de l’ajout').fill('Oublié au recensement');
  await checkAccessibility(page);
  await mill.getByRole('button', { name: 'Ajouter le magasin' }).click();
  await expect(mill.getByText('Magasin ajouté à la collecte.')).toBeInViewport();
  await expect(mill).toBeFocused();
  await mill.getByRole('button', { name: 'Retirer de la collecte' }).click();
  await mill.getByLabel('Raison du retrait').fill('Le magasin a fermé');
  await mill.getByRole('button', { name: 'Retirer le magasin' }).click();
  await expect(mill.getByText('Magasin retiré de la collecte.')).toBeInViewport();
  await market.getByRole('button', { name: 'Retirer de la collecte' }).click();
  await market.getByLabel('Raison du retrait').fill('Essai');
  await market.getByRole('button', { name: 'Retirer le magasin' }).click();
  await expect(market.getByRole('alert')).toContainText('C’est le dernier magasin participant');
  await market.getByRole('button', { name: 'Annuler' }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  // The center reads its stores, but its answers no longer change.
  await page.getByRole('button', { name: 'Se déconnecter' }).click();
  await signIn(page, NORTH);
  await page.getByRole('button', { name, exact: true }).click();
  await expect(page.getByText('Marché du Centre (démo)')).toBeVisible();
  await expect(page.getByText('Supermarché du Pont (démo)')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Participe', exact: true })).toHaveCount(0);
});
