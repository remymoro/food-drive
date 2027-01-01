import { expect, test } from '@playwright/test';
import { OFFICE } from './accounts.js';
import { signIn } from './sign-in.js';

for (const [action, year] of [['edit', 2033], ['create', 2034]] as const) {
  test(`Back closes ${action} when the addressed food drive changes`, async ({ page }) => {
    await page.goto('/connexion');
    await signIn(page, OFFICE);
    await page.getByRole('button', { name: 'Créer une collecte' }).click();
    const name = `History collection ${year}`;
    await page.getByLabel('Nom de la collecte').fill(name);
    await page.getByLabel('Premier jour').fill(`${year}-10-01`);
    await page.getByLabel('Dernier jour').fill(`${year}-10-03`);
    await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
    const collection = page.getByRole('button', { name, exact: true });
    await collection.click();
    await expect(page).toHaveURL(/\/admin\/collectes\/[^/]+$/);
    const address = page.url();
    const progress = page.getByRole('heading', { name: `${name} — suivi des centres` });
    await expect(progress).toBeVisible();

    if (action === 'edit') {
      await page.getByRole('button', { name: 'Modifier la collecte' }).click();
      await expect(page.getByLabel('Nom de la collecte')).toHaveValue(name);
      await page.goBack();
      await expect(page).toHaveURL('/admin');
      await expect(progress).toHaveCount(0);
    } else {
      await page.getByRole('button', { name: 'Créer une collecte' }).click();
      // This address change is part of opening creation and must keep the form open.
      await expect(page).toHaveURL('/admin');
      await expect(page.getByLabel('Nom de la collecte')).toHaveValue('');
      await expect(progress).toHaveCount(0);
      await page.goBack();
      await expect(page).toHaveURL(address);
      await expect(progress).toBeVisible();
    }
    await expect(page.getByLabel('Nom de la collecte')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Créer une collecte' })).toBeVisible();
    await expect(collection).toBeEnabled();
    await collection.click();
    await expect(page.getByRole('button', { name: 'Modifier la collecte' })).toBeVisible();
  });
}

test('an unknown collection address explains its absence', async ({ page }) => {
  await page.goto('/connexion');
  await signIn(page, OFFICE);
  await expect(page).toHaveURL('/admin');
  await page.goto('/admin/collectes/inconnu');
  await expect(page.getByText('Cette collecte n’existe pas.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Créer une collecte' })).toBeVisible();
});
