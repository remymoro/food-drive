import { expect, type Page, test } from '@playwright/test';
import { NORTH, PASSWORD } from './accounts.js';
import { checkAccessibility } from './check-accessibility.js';

const login = (page: Page) => page.getByLabel('Identifiant');
const password = (page: Page) => page.getByLabel('Mot de passe');
const button = (page: Page) => page.getByRole('button', { name: 'Se connecter' });

test('a center signs in, and no script of the page can read its session', async ({ page }) => {
  await page.goto('/');
  await login(page).fill(NORTH);
  await password(page).fill(PASSWORD);
  await button(page).click();

  await expect(page.getByText('Connecté : north')).toBeVisible();
  const cookies = await page.context().cookies();
  expect(cookies.map(({ name, httpOnly }) => [name, httpOnly])).toEqual([['__Host-session', true]]);
  expect(await page.evaluate(() => document.cookie)).toBe('');
});

test('the keyboard is enough, even after a mistake', async ({ page }) => {
  await page.goto('/');
  // The keyboard does not wait for the page, unlike a click.
  await expect(button(page)).toBeVisible();
  await page.keyboard.press('Tab');
  await page.keyboard.type(NORTH);
  await page.keyboard.press('Tab');
  await page.keyboard.type('not my password');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toContainText('n’est pas le bon');

  // The cursor already waits in the password.
  await page.keyboard.type(PASSWORD);
  await page.keyboard.press('Enter');

  await expect(page.getByText('Connecté : north')).toBeVisible();
});

for (const width of [1280, 768, 375]) {
  test(`everybody can read the page, ${width} pixels wide`, async ({ page }) => {
    await page.setViewportSize({ width, height: 720 });
    await page.goto('/');
    await expect(button(page)).toBeInViewport();
    await checkAccessibility(page);
    // axe does not see that a field has no edge.
    for (const field of [login(page), password(page)]) {
      await expect(field).toHaveCSS('border-top-width', '2px');
    }

    await button(page).click();
    await expect(page.getByText('Écrivez votre identifiant.')).toBeVisible();
    await checkAccessibility(page);

    await login(page).fill('nobody');
    await password(page).fill('not my password');
    await button(page).click();
    await expect(page.getByRole('alert')).toContainText('n’est pas le bon');
    await checkAccessibility(page);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
  });
}
