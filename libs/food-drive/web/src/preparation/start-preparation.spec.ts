import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import type { StoreListView } from '@food-drive/food-drive-contract';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { StartPreparation } from './start-preparation.js';

const drive = {
  id: 'drive', name: 'Winter', startDay: '2027-01-10', endDay: '2027-01-12',
  status: 'preparation' as const, closureRequested: false,
};
const rice = { id: 'rice', code: 'D000214', name: 'Riz long', productFamilyId: 'grains' };
const north = { centerId: 'north', name: 'North' };
const south = { centerId: 'south', name: 'South' };
const validatedAt = '2027-01-05T10:00:00Z';

let api: HttpTestingController;
let fixture: ComponentFixture<StartPreparation>;
let page: HTMLElement;
const tick = async () => { await new Promise((resolve) => setTimeout(resolve)); fixture.detectChanges(); };
const text = () => page.textContent!.replace(/\s+/g, ' ');
const button = (name: string) => [...page.querySelectorAll('button')].find((b) => b.textContent?.trim() === name);
const answer = async (path: string, body: object | null, status = 200) => {
  api.expectOne(`/api/food-drives/drive/${path}`).flush(body, { status, statusText: 'test' });
  await tick();
};
async function open(
  actions: { foodDrive: string[]; startRefusal?: string },
  { lists = [], products = [rice] }: { lists?: StoreListView[]; products?: object[] } = {},
) {
  fixture.componentRef.setInput('drive', drive);
  fixture.componentRef.setInput('actions', { ...actions, centers: [] });
  fixture.componentRef.setInput('lists', lists);
  await tick();
  await answer('products-before-start', products);
}

beforeEach(() => {
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
  api = TestBed.inject(HttpTestingController);
  fixture = TestBed.createComponent(StartPreparation);
  page = fixture.nativeElement;
  document.body.append(page);
});
afterEach(() => { try { api.verify(); } finally { page.remove(); TestBed.resetTestingModule(); } });

describe('the next step of a food drive in preparation', () => {
  it.each([
    ['food-drive-start-too-early', 'Démarrage possible à partir du 10/01/2027.'],
    ['food-drive-without-store', 'Il faut au moins un magasin participant pour démarrer.'],
    ['food-drive-without-product', 'Il faut au moins un produit dans la liste pour démarrer.'],
    ['some-new-code', 'La collecte ne peut pas encore démarrer.'],
  ])('says why it cannot start yet: %s', async (startRefusal, message) => {
    await open({ foodDrive: ['edit'], startRefusal });
    expect(text()).toContain(message);
    expect(button('Démarrer la collecte')).toBeUndefined();
  });

  it('tells apart the centers that are still at work from a survey that is over', async () => {
    const tooEarly = { foodDrive: [], startRefusal: 'food-drive-start-too-early' };
    await open(tooEarly, { lists: [{ ...north, validatedAt }, south] });
    expect(text()).toContain('Les centres font le tour de leurs magasins.');

    fixture.componentRef.setInput('lists', [{ ...north, validatedAt }, { ...south, validatedAt }]);
    await tick();
    expect(text()).not.toContain('Les centres font le tour de leurs magasins.');
    expect(text()).toContain('Tous les centres ont validé leur liste.');
  });

  it('lets the administrator read every product, with its code', async () => {
    await open(
      { foodDrive: [], startRefusal: 'food-drive-start-too-early' },
      { products: [rice, { ...rice, id: 'other', code: 'D000399', name: 'Autres conserves' }] },
    );
    expect(text()).toContain('2 produits');
    expect([...page.querySelectorAll('details li')].map((li) => li.textContent!.replace(/\s+/g, ' ').trim()))
      .toEqual(['D000214 Riz long', 'D000399 Autres conserves']);
  });

  it('does not pass a failed read for an empty list, and reads again', async () => {
    fixture.componentRef.setInput('drive', drive);
    fixture.componentRef.setInput('actions', { foodDrive: ['start'], centers: [] });
    await tick();
    await answer('products-before-start', {}, 503);
    expect(text()).toContain('Impossible de lire la liste des produits.');
    expect(text()).not.toContain('0 produit');
    button('Réessayer les produits')!.click();
    await tick();
    await answer('products-before-start', [rice]);
    expect(text()).toContain('1 produit');
  });
});

describe('the start of a food drive', () => {
  const ready = { foodDrive: ['start'] };
  let events: string[];
  beforeEach(() => {
    events = [];
    fixture.componentInstance.started.subscribe(() => events.push('started'));
    fixture.componentInstance.refused.subscribe(() => events.push('refused'));
    fixture.componentInstance.formActive.subscribe((active) => events.push(active ? 'open' : 'closed'));
  });
  async function confirm() {
    button('Démarrer la collecte')!.click();
    await tick();
    await answer('products-before-start', [rice]);
  }

  it('asks to confirm with the products in sight, and reminds of what has no code of its own', async () => {
    await open(ready, { lists: [{ ...north, validatedAt }, south] });
    await confirm();

    expect(document.activeElement?.textContent?.replace(/\s+/g, ' ').trim()).toBe('Démarrer la collecte « Winter » ?');
    expect(page.querySelector('details')!.open).toBe(true);
    expect(text()).toContain('La liste des produits ne changera plus.');
    expect(text()).toContain('Les centres ne changeront plus leurs réponses.');
    expect(text()).toContain('Les produits « Autres » sont-ils dans la liste ?');
    // A warning only: the start stays possible.
    expect(text()).toContain('1 centre n’a pas validé sa liste : South.');
    expect(events.at(-1)).toBe('open');

    button('Annuler')!.click();
    await tick();
    expect(document.activeElement).toBe(button('Démarrer la collecte'));
    expect(events.at(-1)).toBe('closed');
  });

  it('starts only once, whatever the number of clicks', async () => {
    await open(ready);
    await confirm();
    const start = button('Oui, démarrer')!;
    start.click();
    start.click();
    await tick();
    const request = api.expectOne('/api/food-drives/drive/start');
    expect(request.request.method).toBe('POST');
    expect(request.request.timeout).toBe(15_000);
    expect(button('Annuler')).toBeUndefined();
    request.flush(null, { status: 204, statusText: 'ok' });
    await tick();
    expect(events.at(-1)).toBe('closed');
    expect(events).toContain('started');
    // The list of food drives has not been read again yet: no second start meanwhile.
    expect(button('Démarrer la collecte')).toBeUndefined();
  });

  it('does not start with a list that could not be read again', async () => {
    await open(ready);
    button('Démarrer la collecte')!.click();
    await tick();
    button('Oui, démarrer')!.click();
    await tick();
    await answer('products-before-start', {}, 503);
    expect(button('Oui, démarrer')).toBeUndefined();
    expect(text()).toContain('Impossible de lire la liste des produits.');
    api.expectNone('/api/food-drives/drive/start');
  });

  it.each([
    [{ code: 'food-drive-without-store' }, 422, 'Il faut au moins un magasin participant pour démarrer.'],
    [{ code: 'food-drive-not-in-preparation' }, 422, 'Cette collecte n’est plus en préparation.'],
    [null, 504, 'Le démarrage n’a pas pu être confirmé.'],
  ])('explains a start that did not go through: %o', async (body, status, message) => {
    await open(ready);
    await confirm();
    button('Oui, démarrer')!.click();
    await tick();
    await answer('start', body, status);
    expect(page.querySelector('[role=alert]')!.textContent).toContain(message);
    expect(events).toContain('refused');
    expect(events).not.toContain('started');
    expect(button('Oui, démarrer')).toBeDefined();
  });

  it('forgets the confirmation when another food drive is chosen', async () => {
    await open(ready);
    await confirm();
    fixture.componentRef.setInput('drive', { ...drive, id: 'other' });
    await tick();
    api.expectOne('/api/food-drives/other/products-before-start').flush([rice]);
    await tick();
    expect(button('Oui, démarrer')).toBeUndefined();
    expect(events.at(-1)).toBe('closed');
  });
});
