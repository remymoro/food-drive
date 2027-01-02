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

test('the administrator is told what is missing, reads the products, starts, then corrects the stores', async ({ page, browser }) => {
  test.setTimeout(60_000);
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

  // Keep the center signed in with the preparation view and its original list.
  const centerContext = await browser.newContext({
    baseURL: new URL(page.url()).origin,
    viewport: { width: 375, height: 812 },
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
  });
  const centerPage = await centerContext.newPage();
  await centerPage.goto('/connexion');
  await signIn(centerPage, NORTH);
  await centerPage.getByRole('button', { name, exact: true }).click();
  await expect(centerPage.getByRole('heading', { name: `Mes magasins — ${name}` })).toBeVisible();
  // It is told about the store that it received above.
  const bell = centerPage.getByRole('button', { name: /Notifications/ });
  await expect(bell).toContainText('1 non lue');
  await bell.click();
  const told = centerPage.getByRole('region', { name: 'Notifications' });
  await expect(told).toContainText('vous est confié');
  await checkAccessibility(centerPage);
  await told.getByRole('button', { name: 'Marquer comme lue' }).click();
  await expect(bell).not.toContainText('non lue');
  await told.getByRole('button', { name: 'Fermer' }).click();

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
  // No manual reload or click on the bell is needed for the start notification.
  await expect(bell).toContainText('1 non lue', { timeout: 12_000 });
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

  await bell.click();
  const notificationRow = centerPage.getByRole('region', { name: 'Notifications' }).locator('li', { hasText: `«\u00a0${name}\u00a0» a démarré` });
  await notificationRow.getByRole('button', { name: 'Ouvrir la collecte' }).click();
  await expect(bell).not.toContainText('non lue');
  await expect(centerPage.getByRole('heading', { name: 'De quel magasin viennent les dons ?' })).toBeVisible();
  await weighAsACenter(centerPage);
  await centerContext.close();
});

/** With the keyboard only once the store is chosen: a reader of bar codes is nothing else. */
async function weighAsACenter(page: Page): Promise<void> {
  // Its answers no longer change, and the store given by the other center is here.
  await expect(page.getByRole('button', { name: 'Participe', exact: true })).toHaveCount(0);
  await expect(page.getByText('Supermarché du Pont (démo)')).toHaveCount(0);
  await expect(page.getByText('Rien de pesé pour l’instant')).toHaveCount(1);
  await checkAccessibility(page);
  await card(page, 'Marché du Centre (démo)').getByRole('button', { name: 'Peser pour ce magasin' }).click();
  await expect(page.getByText('3 place de la Halle')).toBeVisible();
  await checkAccessibility(page);
  await page.getByRole('button', { name: 'Oui, c’est ce magasin' }).click();
  await expect(page.getByRole('button', { name: /Notifications/ })).toHaveCount(0);

  const scan = async (typed: string) => {
    await page.keyboard.type(typed);
    await page.keyboard.press('Enter');
  };
  await expect(page.getByLabel('Scannez un produit')).toBeFocused();
  await scan('D999999');
  await expect(page.getByText('Reçu : « D999999 »')).toBeInViewport();
  await scan('d000214');
  await expect(page.getByLabel('Combien pèse « Riz long (démo) » ?')).toBeFocused();
  await checkAccessibility(page);
  await scan('12,3');
  await scan('D000418');
  await scan('7');
  await expect(page.getByLabel('Scannez un produit')).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await keepsTheLot(page, scan);

  // The server keeps the lot, but its answer never comes back.
  const record = /\/weighings\/[0-9a-f-]{36}$/;
  await page.route(record, async (route) => { await route.fetch(); await route.abort(); }, { times: 1 });
  await page.context().setOffline(true);
  await page.getByRole('button', { name: 'Enregistrer ce lot (2 produits)' }).click();
  await expect(page.getByText('Lot gardé en attente d’envoi')).toBeInViewport();
  await expect(page.getByRole('heading', { name: 'Passages en attente d’envoi (1)' })).toBeVisible();
  const attempted = page.waitForEvent('requestfailed', { predicate: (request) => record.test(request.url()) });
  await page.context().setOffline(false);
  await attempted;
  await page.getByRole('button', { name: 'Réessayer les envois' }).click();
  await expect(page.getByRole('heading', { name: 'Passage n° 1 enregistré, merci !' })).toBeFocused();
  await checkAccessibility(page);

  // Once only, and rounded up by the rules.
  const weighings = page.getByRole('region', { name: 'Déjà enregistré pour ce magasin' });
  await expect(weighings.getByText('Passage n° 1')).toHaveCount(1);
  await expect(weighings.getByText('Riz long (démo) 13 kg')).toBeVisible();
  await expect(weighings.getByText('20 kg').first()).toBeVisible();

  await weighings.getByRole('button', { name: 'Je me suis trompé : annuler le passage n° 1' }).click();
  await weighings.getByLabel('Que s’est-il passé ?').fill('Essai');
  await checkAccessibility(page);
  await weighings.getByRole('button', { name: 'Oui, annuler ce passage' }).click();
  await expect(weighings.getByText('Annulé, non compté')).toBeVisible();
  await expect(weighings.getByText('0 kg', { exact: true })).toBeVisible();

  // Refused once, then sent again as the very same passage.
  await page.getByRole('button', { name: 'Du même magasin' }).click();
  await expect(page.getByLabel('Scannez un produit')).toBeFocused();
  await scan('D000214');
  await scan('5');
  await refuseOnce(page, record);
  await page.getByRole('button', { name: 'Enregistrer ce lot (1 produit)' }).click();
  await expect(page.getByText(/^Refusé : Votre centre a terminé ses saisies/)).toBeVisible();
  await checkAccessibility(page);
  await page.getByRole('button', { name: 'Réessayer ce lot' }).click();
  await expect(page.getByRole('heading', { name: 'Passage n° 2 enregistré, merci !' })).toBeFocused();

  await page.getByRole('button', { name: 'D’un autre magasin' }).click();
  await expect(page.getByRole('heading', { name: 'De quel magasin viennent les dons ?' })).toBeVisible();

  // Refused again: it is still here after the page was closed, until somebody abandons it.
  await card(page, 'Marché du Centre (démo)').getByRole('button', { name: 'Peser pour ce magasin' }).click();
  await page.getByRole('button', { name: 'Oui, c’est ce magasin' }).click();
  await expect(page.getByLabel('Scannez un produit')).toBeFocused();
  await scan('D000418');
  await scan('3');
  await refuseOnce(page, record);
  await page.getByRole('button', { name: 'Enregistrer ce lot (1 produit)' }).click();
  await expect(page.getByRole('button', { name: 'Abandonner ce lot' })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Abandonner ce lot' }).click();
  await checkAccessibility(page);
  await page.getByRole('button', { name: 'Oui, abandonner ce lot' }).click();
  await expect(page.getByText('Le lot est abandonné : il ne compte pas.')).toBeFocused();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'De quel magasin viennent les dons ?' })).toBeVisible();
  await expect(page.getByText('Passages en attente d’envoi')).toHaveCount(0);
}

/** What the API answers once the center is done. It never saw this lot. */
async function refuseOnce(page: Page, record: RegExp): Promise<void> {
  await page.route(
    record,
    (route) => route.fulfill({ status: 422, json: { code: 'center-entry-completed' } }),
    { times: 1 },
  );
}

/** With the real storage and the real tabs of a browser: no unit test has them. */
async function keepsTheLot(page: Page, scan: (typed: string) => Promise<void>): Promise<void> {
  const kept = page.getByText('Gardé sur cet ordinateur');
  await expect(kept).toBeVisible();
  await page.reload();
  await expect(page.getByText('Voici le lot que vous aviez commencé.')).toBeVisible();
  await expect(page.getByText('12,3 kg')).toBeVisible();

  // A transient read failure must never allow a new lot to overwrite this one.
  await page.addInitScript(() => {
    if (sessionStorage.getItem('fail-basket-read') !== 'yes') return;
    sessionStorage.removeItem('fail-basket-read');
    const get = IDBObjectStore.prototype.get;
    IDBObjectStore.prototype.get = () => { throw new DOMException('Read failed', 'UnknownError'); };
    Object.assign(window, { repairBasketRead: () => (IDBObjectStore.prototype.get = get) });
  });
  await page.evaluate(() => sessionStorage.setItem('fail-basket-read', 'yes'));
  await page.reload();
  await expect(page.getByText('Impossible de lire le lot gardé sur cet ordinateur')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Peser pour ce magasin' })).toHaveCount(0);
  await page.evaluate(() => (window as unknown as { repairBasketRead: () => void }).repairBasketRead());
  await page.getByRole('button', { name: 'Réessayer la lecture du lot' }).click();
  await expect(page.getByText('12,3 kg')).toBeVisible();

  await page.goBack();
  await page.goForward();
  await expect(page.getByText('12,3 kg')).toBeVisible();
  await checkAccessibility(page);

  // The network stops while the page is open: a new product is still known, and still kept.
  await page.context().setOffline(true);
  await scan('D000527');
  await scan('5');
  await expect(page.getByRole('button', { name: 'Enregistrer ce lot (3 produits)' })).toBeVisible();
  await expect(kept).toBeVisible();
  await page.context().setOffline(false);

  // Another tab waits for its turn, then finds the lot.
  const otherTab = await page.context().newPage();
  await otherTab.goto(page.url());
  await expect(otherTab.getByText('Une pesée est déjà ouverte dans un autre onglet')).toBeVisible();
  const address = page.url();
  await page.goto('/donnees-conservees');
  await expect(page.getByText('Le lot en cours de pesée')).toBeVisible();
  await expect(otherTab.getByText('12,3 kg')).toBeVisible();
  await otherTab.close();
  await page.goto(address);
  await expect(page.getByText('12,3 kg')).toBeVisible();

  // A full disk: the screen never says that the lot is kept.
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = () => { throw new DOMException('Full', 'QuotaExceededError'); };
    Object.assign(window, { repair: () => (IDBObjectStore.prototype.put = put) });
  });
  await page.getByRole('button', { name: /^Retirer Petits pots/ }).click();
  await expect(page.getByText('Cet ordinateur ne peut pas garder ce lot')).toBeVisible();
  await expect(kept).toHaveCount(0);
  // A previous editable copy is still on disk: a send must not leave the browser.
  const pendingWrite = /\/weighings\/[0-9a-f-]{36}$/;
  await page.route(pendingWrite, async (route) => route.abort());
  await page.getByRole('button', { name: 'Enregistrer ce lot (2 produits)' }).click();
  await expect(page.getByText('Impossible de préparer l’envoi de ce lot')).toBeVisible();
  await page.unroute(pendingWrite);
  await page.evaluate(() => (window as unknown as { repair: () => void }).repair());
}
