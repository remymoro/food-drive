import { expect, test } from '@playwright/test';
import { NORTH } from './accounts.js';
import { signIn } from './sign-in.js';

test('a session that is over does not open the space again', async ({ page }) => {
  await page.goto('/');
  await signIn(page, NORTH);
  await expect(page).toHaveURL('/centre');
  // Twelve hours later, the browser has removed the cookie by itself.
  await page.context().clearCookies();

  await page.reload();

  await expect(page).toHaveURL('/connexion');
  await expect(page.getByText(NORTH)).toHaveCount(0);
});
