import { expect, test } from '@playwright/test';
import { NORTH, OFFICE } from './accounts.js';
import { checkAccessibility } from './check-accessibility.js';
import { signIn } from './sign-in.js';

test('the administrator reminds a center, the center reads the reminder, and the administrator validates on its behalf', async ({
  page,
  browser,
}) => {
  const driveName = 'Collecte relance et validation 2038';

  // 1. Administrator creates a food drive and reminds Centre Nord.
  await page.goto('/connexion');
  await signIn(page, OFFICE);
  await page.getByRole('button', { name: 'Créer une collecte' }).click();
  await page.getByLabel('Nom de la collecte').fill(driveName);
  await page.getByLabel('Premier jour').fill('2038-10-01');
  await page.getByLabel('Dernier jour').fill('2038-10-03');
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await page.getByRole('button', { name: driveName, exact: true }).click();

  const northSurveyCard = page
    .getByRole('region', { name: 'Recensement des magasins' })
    .locator('li', { hasText: 'Centre Nord (démo)' })
    .first();

  await expect(northSurveyCard.getByRole('button', { name: 'Relancer' })).toBeVisible();
  await expect(northSurveyCard.getByRole('button', { name: 'Valider à sa place' })).toHaveCount(0);
  await checkAccessibility(page);

  await northSurveyCard.getByRole('button', { name: 'Relancer' }).click();
  await expect(northSurveyCard.getByText('Relance envoyée à Centre Nord (démo).')).toBeVisible();
  // While the reminder is unread, the administrator cannot remind Centre Nord again.
  await expect(northSurveyCard.getByRole('button', { name: 'Relancer' })).toHaveCount(0);

  // 2. Centre Nord receives the reminder on its bell and marks it as read.
  const centerContext = await browser.newContext({
    baseURL: new URL(page.url()).origin,
    viewport: { width: 375, height: 812 },
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
  });
  const centerPage = await centerContext.newPage();
  await centerPage.goto('/connexion');
  await signIn(centerPage, NORTH);

  const bell = centerPage.getByRole('button', { name: /Notifications/ });
  await expect(bell).toContainText('1 non lue');
  await bell.click();
  const panel = centerPage.getByRole('region', { name: 'Notifications', exact: true });
  const row = panel.locator('li', { hasText: driveName });
  await expect(row).toContainText(`Votre liste de magasins est attendue pour « ${driveName} ».`);
  await row.getByRole('button', { name: 'Marquer comme lue' }).click();
  await expect(bell).not.toContainText('non lue');
  await centerContext.close();

  // 3. Administrator refreshes, can remind again now that it was read, answers all Centre Est stores, and validates on its behalf.
  await page.getByRole('button', { name: 'Actualiser' }).click();
  await expect(northSurveyCard.getByRole('button', { name: 'Relancer' })).toBeVisible();

  const millRow = page
    .getByRole('region', { name: 'Recensement des magasins' })
    .locator('li', { has: page.locator('fd-store-identity', { hasText: 'Boutique du Moulin (démo)' }) });
  await millRow.getByRole('button', { name: 'Corriger la réponse' }).click();
  await millRow.getByRole('button', { name: 'Participe', exact: true }).click();
  await millRow.getByLabel('Raison de la correction').fill('Confirmé par téléphone');
  await millRow.getByRole('button', { name: 'Enregistrer la correction' }).click();

  const eastSurveyCard = page
    .getByRole('region', { name: 'Recensement des magasins' })
    .locator('li', { hasText: 'Centre Est (démo)' })
    .first();
  await expect(eastSurveyCard.getByRole('button', { name: 'Valider à sa place' })).toBeVisible();
  await eastSurveyCard.getByRole('button', { name: 'Valider à sa place' }).click();
  await expect(eastSurveyCard).toContainText('Valider la liste à la place de Centre Est (démo) ?');
  await checkAccessibility(page);
  await eastSurveyCard.getByRole('button', { name: 'Oui, valider la liste' }).click();
  await expect(eastSurveyCard.getByText('Liste validée pour Centre Est (démo).')).toBeVisible();
  await expect(eastSurveyCard).toContainText('Liste validée');
  await expect(eastSurveyCard.getByRole('button', { name: 'Valider à sa place' })).toHaveCount(0);
  await expect(eastSurveyCard.getByRole('button', { name: 'Relancer' })).toHaveCount(0);
  await checkAccessibility(page);
});
