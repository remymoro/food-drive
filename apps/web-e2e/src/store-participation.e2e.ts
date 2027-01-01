import { expect, test } from '@playwright/test';
import { NORTH, OFFICE } from './accounts.js';
import { checkAccessibility } from './check-accessibility.js';
import { signIn } from './sign-in.js';

test('a center answers, validates with unanswered stores, uses Back and mobile, then admin corrects', async ({
  page,
}) => {
  const driveName = 'Collecte recensement 2036';

  // 1. Administrator creates a food drive in preparation.
  await page.goto('/connexion');
  await signIn(page, OFFICE);
  await page.getByRole('button', { name: 'Créer une collecte' }).click();
  await page.getByLabel('Nom de la collecte').fill(driveName);
  await page.getByLabel('Premier jour').fill('2036-10-01');
  await page.getByLabel('Dernier jour').fill('2036-10-03');
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(page.getByRole('button', { name: driveName, exact: true })).toBeVisible();

  // 2. Center signs in and sees its stores with name and address.
  await page.getByRole('button', { name: 'Se déconnecter' }).click();
  await signIn(page, NORTH);
  await expect(page).toHaveURL('/centre');
  await page.getByRole('button', { name: driveName, exact: true }).click();
  await expect(page).toHaveURL(/\/centre\/collectes\/[^/]+$/);
  await expect(page.getByRole('heading', { name: `Mes magasins — ${driveName}` })).toBeVisible();
  await expect(page.getByText('Marché du Centre (démo)')).toBeVisible();
  await expect(page.getByText('Épicerie des Halles (démo)').first()).toBeVisible();
  await checkAccessibility(page);

  // Answers for the first store, leaves the others unanswered, and validates anyway.
  const firstStore = page.locator('li', { hasText: 'Marché du Centre (démo)' });
  await firstStore.getByRole('button', { name: 'Participe', exact: true }).click();
  await expect(page.getByText('Réponse enregistrée.')).toBeVisible();
  await expect(firstStore.getByRole('button', { name: 'Participe', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(firstStore.getByText(/Répondu le/)).toBeVisible();

  await expect(page.getByText(/2 magasin\(s\) n’ont pas encore répondu/)).toBeVisible();
  await page.getByRole('button', { name: 'Valider ma liste de magasins' }).click();
  await expect(page.getByText('Liste de magasins validée.')).toBeVisible();
  await expect(page.getByText(/Liste validée le/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Valider ma liste de magasins' })).toHaveCount(0);

  // Phone viewport check (375px) without horizontal overflow.
  await page.setViewportSize({ width: 375, height: 812 });
  await checkAccessibility(page);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBe(0);

  // Back button returns to /centre without an open store panel.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goBack();
  await expect(page).toHaveURL('/centre');
  await expect(page.getByRole('heading', { name: `Mes magasins — ${driveName}` })).toHaveCount(0);

  // 3. Administrator views all centers' stores and corrects an answer with a required reason.
  await page.getByRole('button', { name: 'Se déconnecter' }).click();
  await signIn(page, OFFICE);
  await page.getByRole('button', { name: driveName, exact: true }).click();

  const storesSection = page.getByRole('region', { name: 'Magasins de la collecte' });
  await expect(storesSection).toBeVisible();
  await expect(storesSection.getByText('Supermarché du Pont (démo)')).toBeVisible();
  await expect(storesSection.getByText('Boutique du Moulin (démo)')).toBeVisible();

  const marketRow = storesSection.locator('li', { hasText: 'Marché du Centre (démo)' });
  await marketRow.getByRole('button', { name: 'Corriger la réponse' }).click();
  await marketRow.getByRole('button', { name: 'Enregistrer la correction' }).click();
  await expect(marketRow.getByLabel('Raison de la correction')).toBeFocused();
  await expect(marketRow.getByText('Écrivez la raison de la correction.')).toBeVisible();
  await checkAccessibility(page);

  await marketRow.getByRole('button', { name: 'Ne participe pas', exact: true }).click();
  await marketRow.getByLabel('Raison de la correction').fill('Fermé pour travaux');
  await marketRow.getByRole('button', { name: 'Enregistrer la correction' }).click();
  await expect(storesSection.getByText('Réponse corrigée.')).toBeVisible();
  await expect(marketRow.getByText('Ne participe pas', { exact: true })).toBeVisible();
});
