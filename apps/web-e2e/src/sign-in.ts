import type { Page } from '@playwright/test';
import { PASSWORD } from './accounts.js';

/** From the sign-in page, as somebody would do it. */
export async function signIn(page: Page, login: string): Promise<void> {
  await page.getByLabel('Identifiant').fill(login);
  await page.getByLabel('Mot de passe').fill(PASSWORD);
  await page.getByRole('button', { name: 'Se connecter' }).click();
}
