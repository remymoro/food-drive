import { expect, test } from '@playwright/test';
import { NORTH, OFFICE } from './accounts.js';
import { checkAccessibility } from './check-accessibility.js';
import { signIn } from './sign-in.js';

test('a center answers for every store, validates, uses Back and mobile, then admin corrects', async ({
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

  // On a phone, the last store never moves, disappears or loses its feedback/focus.
  await page.setViewportSize({ width: 375, height: 812 });
  const myStores = page.getByRole('region', { name: `Mes magasins — ${driveName}` });
  const identities = myStores.locator('fd-store-identity');
  await expect(identities).toHaveCount(3);
  const initialOrder = await identities.allTextContents();
  const lastStore = myStores.locator('li', { hasText: 'Marché du Centre (démo)' });
  await expect(identities.last()).toContainText('Marché du Centre (démo)');
  const participate = lastStore.getByRole('button', { name: 'Participe', exact: true });
  const command = /\/api\/food-drives\/[^/]+\/stores\/[^/]+\/participation$/;
  await page.route(command, async (route) => {
    await route.fulfill({ status: 422, json: { code: 'store-managed-by-another-center' } });
  }, { times: 1 });
  await participate.click();
  await expect(lastStore.getByRole('alert')).toContainText('Ce magasin est géré par un autre centre');
  await expect(page.getByRole('alert').filter({ hasText: 'Ce magasin est géré par un autre centre' })).toHaveCount(1);

  const reads = /\/api\/food-drives\/[^/]+\/(stores|unanswered-stores|possible-actions)$/;
  let releaseReads!: () => void;
  const held = new Promise<void>((resolve) => { releaseReads = resolve; });
  await page.route(reads, async (route) => {
    await held;
    await route.continue();
  });
  try {
    const reload = page.waitForRequest(reads);
    await participate.click();
    await reload;
    await expect(lastStore.getByText('Réponse enregistrée.')).toBeVisible();
    await expect(lastStore.getByRole('alert')).toHaveCount(0);
    await expect(identities).toHaveCount(3);
    await expect(participate).toBeFocused();
    await expect(myStores.getByText('Chargement des magasins…')).toHaveCount(0);
    expect(await identities.allTextContents()).toEqual(initialOrder);
  } finally {
    releaseReads();
  }
  await expect(participate).toHaveAttribute('aria-pressed', 'true');
  await expect(lastStore.getByText(/Répondu le/)).toBeVisible();
  expect(await identities.allTextContents()).toEqual(initialOrder);
  await expect(participate).toBeFocused();
  await page.unroute(reads);

  await expect(page.getByText(/2 magasin\(s\) n’ont pas encore répondu/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Valider ma liste de magasins' })).toBeDisabled();
  for (const silent of [0, 1]) {
    const store = myStores.locator('li', { hasText: 'Épicerie des Halles (démo)' }).nth(silent);
    await store.getByRole('button', { name: 'Ne participe pas', exact: true }).click();
    await expect(store.getByText('Réponse enregistrée.')).toBeVisible();
  }
  await expect(page.getByText('Tous vos magasins ont une réponse.')).toBeVisible();
  await page.getByRole('button', { name: 'Valider ma liste de magasins' }).click();
  await expect(page.getByText('Liste de magasins validée.')).toBeVisible();
  await expect(page.getByText(/Liste validée le/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Valider ma liste de magasins' })).toHaveCount(0);
  await expect(page.getByText(/Votre liste est fermée/)).toBeVisible();
  await expect(myStores.getByRole('button', { name: 'Participe', exact: true })).toHaveCount(0);

  // Phone viewport check (375px) without horizontal overflow.
  await page.setViewportSize({ width: 375, height: 812 });
  await checkAccessibility(page);
  // Four header items form two rows, rather than wrapping onto three or more.
  const header = page.locator('header');
  const brand = await header.getByText('Food Drive', { exact: true }).boundingBox();
  const account = await header.getByText(/Connecté :/).boundingBox();
  const keptData = await header.getByRole('link', { name: 'Données conservées' }).boundingBox();
  const signOut = await header.getByRole('button', { name: 'Se déconnecter' }).boundingBox();
  const centerY = (box: NonNullable<typeof brand>) => box.y + box.height / 2;
  expect(Math.abs(centerY(brand!) - centerY(account!))).toBeLessThan(5);
  expect(Math.abs(centerY(keptData!) - centerY(signOut!))).toBeLessThan(5);
  expect(centerY(keptData!)).toBeGreaterThan(centerY(brand!));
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

  const storesSection = page.getByRole('region', { name: 'Recensement des magasins' });
  await expect(storesSection).toBeVisible();
  await expect(storesSection.getByText('Supermarché du Pont (démo)')).toBeVisible();
  await expect(storesSection.getByText('Boutique du Moulin (démo)')).toBeVisible();

  await expect(storesSection.locator('li', { hasText: 'Centre Nord (démo)' }).first()).toContainText('3 réponses sur 3');

  const marketRow = storesSection.locator('li', { hasText: 'Marché du Centre (démo)' });
  await marketRow.getByRole('button', { name: 'Corriger la réponse' }).click();
  await expect(page.getByRole('button', { name: 'Créer une collecte' })).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL('/admin');
  await expect(page.getByRole('button', { name: 'Créer une collecte' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Actualiser' })).toBeVisible();
  await expect(page.getByRole('button', { name: driveName, exact: true })).toBeEnabled();
  await page.getByRole('button', { name: driveName, exact: true }).click();
  await marketRow.getByRole('button', { name: 'Corriger la réponse' }).click();
  await marketRow.getByRole('button', { name: 'Enregistrer la correction' }).click();
  await expect(marketRow.getByLabel('Raison de la correction')).toBeFocused();
  await expect(marketRow.getByText('Écrivez la raison de la correction.')).toBeVisible();
  await checkAccessibility(page);

  await marketRow.getByRole('button', { name: 'Ne participe pas', exact: true }).click();
  await marketRow.getByLabel('Raison de la correction').fill('Fermé pour travaux');
  await marketRow.getByRole('button', { name: 'Enregistrer la correction' }).click();
  await expect(marketRow.getByText('Réponse corrigée.')).toBeInViewport();
  await expect(marketRow.getByRole('button', { name: 'Corriger la réponse' })).toBeFocused();
  await expect(marketRow.getByText('Ne participe pas', { exact: true })).toBeVisible();
});
