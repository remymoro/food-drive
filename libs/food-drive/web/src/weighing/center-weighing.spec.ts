import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CenterWeighing } from './center-weighing.js';

const drive = {
  id: 'drive', name: 'Winter', startDay: '2027-01-10', endDay: '2027-01-12',
  status: 'running' as const, closureRequested: false,
};
const store = (id: string, name: string, street: string, more: object = {}) => ({
  id, name, address: { street, postalCode: '00100', city: 'Town' },
  centerId: 'north', status: 'participates', weighings: 0, kilograms: 0, ...more,
});
const MARKET = store('market', 'Marché', '3 place');
const RICE = { id: 'rice', code: 'D000214', name: 'Riz long', productFamilyId: 'grains' };
const MILK = { id: 'milk', code: 'D000418', name: 'Lait', productFamilyId: 'dairy' };
const TWIN_A = store('twin-a', 'Épicerie', '18 rue du Four');
const TWIN_B = store('twin-b', 'Épicerie', '45 rue des Tilleuls');

let api: HttpTestingController;
let fixture: ComponentFixture<CenterWeighing>;
let page: HTMLElement;
let focused: boolean[];
const tick = async () => { await new Promise((resolve) => setTimeout(resolve)); fixture.detectChanges(); };
const text = () => page.textContent!.replace(/\s+/g, ' ');
const button = (name: string) =>
  [...page.querySelectorAll('button')].find((b) => b.textContent?.replace(/\s+/g, ' ').trim() === name);
const answer = async (path: string, body: object | null, status = 200) => {
  api.expectOne(`/api/food-drives/drive/${path}`).flush(body, { status, statusText: 'test' });
  await tick();
};
async function open(stores: object[] = [MARKET], actions = ['weigh', 'cancel-weighing', 'complete']) {
  fixture.componentRef.setInput('foodDrive', drive);
  await tick();
  await answer('possible-actions', { foodDrive: [], centers: [{ id: 'north', actions }] });
  await answer('stores', stores);
  await answer('products', [RICE, MILK]);
}

beforeEach(() => {
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
  api = TestBed.inject(HttpTestingController);
  fixture = TestBed.createComponent(CenterWeighing);
  focused = [];
  fixture.componentInstance.focused.subscribe((value) => focused.push(value));
  page = fixture.nativeElement;
  document.body.append(page);
});
afterEach(() => { try { api.verify(); } finally { page.remove(); TestBed.resetTestingModule(); } });

describe('the store that a center weighs for', () => {
  it('only offers the participating stores, and warns of two with the same name', async () => {
    await open([MARKET, TWIN_A, TWIN_B, store('no', 'Refused', '1 rue', { status: 'declines' })]);
    const cards = [...page.querySelectorAll('li')].map((li) => li.textContent!.replace(/\s+/g, ' '));
    expect(cards).toHaveLength(3);
    expect(cards[0]).not.toContain('Même nom');
    expect(cards[1]).toContain('18 rue du Four');
    expect(cards[1]).toContain('Même nom');
    expect(cards[2]).toContain('45 rue des Tilleuls');
  });

  it('asks to check the address before weighing, and lets go back', async () => {
    await open([TWIN_A, TWIN_B]);
    [...page.querySelectorAll('button')].filter((b) => b.textContent?.includes('Peser pour ce magasin'))[1]!.click();
    await tick();
    expect(document.activeElement?.textContent).toContain('C’est bien ce magasin');
    expect(text()).toContain('45 rue des Tilleuls');
    expect(text()).not.toContain('18 rue du Four');
    expect(focused.at(-1)).toBe(false);

    button('Non, choisir un autre')!.click();
    await tick();
    expect(text()).toContain('18 rue du Four');
  });

  it('only reads once the entries are closed', async () => {
    await open([{ ...MARKET, weighings: 2, kilograms: 30 }], []);
    expect(text()).toContain('La saisie est fermée pour votre centre.');
    expect(text()).toContain('2 passages · 30 kg');
    expect(button('Peser pour ce magasin')).toBeUndefined();
    expect(button('Voir ses pesées')).toBeDefined();
  });

  it('explains that no store participates', async () => {
    await open([{ ...MARKET, status: 'declines' }], []);
    expect(text()).toContain('Aucun de vos magasins ne participe à cette collecte.');
  });
});

describe('a lot', () => {
  const field = () => page.querySelector<HTMLInputElement>('#weighing-field')!;
  const message = () => page.querySelector('#weighing-message')!.textContent!.replace(/\s+/g, ' ').trim();
  /** What a reader of bar codes does: it types, then sends Enter. */
  const enter = async (typed: string) => {
    field().value = typed;
    field().form!.requestSubmit();
    await tick();
  };
  const weigh = async (code: string, kilograms: string) => { await enter(code); await enter(kilograms); };
  const click = async (name: string) => { button(name)!.click(); await tick(); };
  const sent = () => api.expectOne(({ url }) => url.startsWith('/api/food-drives/drive/stores/market/weighings/'));
  const lost = { status: 504, statusText: 'test' };
  beforeEach(async () => {
    await open();
    await click('Peser pour ce magasin');
    await click('Oui, c’est ce magasin');
    await answer('stores/market/weighings', []);
  });

  it('takes products and weights one after the other, without a mouse, then records them in order', async () => {
    expect(focused.at(-1)).toBe(true);
    expect(document.activeElement).toBe(field());
    await enter('d000214');
    expect(text()).toContain('Combien pèse « Riz long » ?');
    await enter('12,3');
    expect(text()).toContain('12,3 kg');
    expect(document.activeElement).toBe(field());
    await weigh('D000418', '7');
    await click('Enregistrer ce lot (2 produits)');

    const request = sent();
    expect(request.request.method).toBe('PUT');
    expect(request.request.url).toMatch(/weighings\/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
    expect(request.request.body).toEqual({
      lines: [{ productId: 'rice', kilograms: 12.3 }, { productId: 'milk', kilograms: 7 }],
    });
    request.flush({ number: 3 });
    await tick();
    await answer('stores/market/weighings', []);
    expect(document.activeElement?.textContent?.replace(/\s+/g, ' ')).toContain('Passage n° 3 enregistré');

    await click('Du même magasin');
    expect(document.activeElement).toBe(field());
    expect(text()).toContain('Rien pour l’instant.');
  });

  it('refuses an unknown code, and shows what was received', async () => {
    await enter('Dàààé"é');
    expect(message()).toContain('Ce code n’est pas dans la liste de la collecte. Reçu : « Dàààé"é »');
    expect(text()).toContain('Scannez un produit');
  });

  it.each([
    ['D000418', 'Attendez : il manque le poids de « Riz long »'],
    ['0', 'Ce poids n’est pas possible.'],
    ['3017620422003', 'Ce poids n’est pas possible.'],
  ])('keeps waiting for the weight after "%s"', async (typed, expected) => {
    await enter('D000214');
    await enter(typed);
    expect(message()).toContain(expected);
    expect(text()).toContain('Combien pèse « Riz long » ?');
    await click('Ce n’est pas ce produit');
    expect(text()).toContain('Scannez un produit');
  });

  it('does not record a product without its weight, nor leave the store with a lot', async () => {
    await weigh('D000214', '12');
    await enter('D000418');
    await click('Enregistrer ce lot (1 produit)');
    expect(message()).toContain('Il manque encore le poids de « Lait »');
    await click('Changer de magasin');
    expect(text()).toContain('avant de changer de magasin');

    await click('Ce n’est pas ce produit');
    page.querySelector<HTMLButtonElement>('[aria-label="Retirer Riz long, 12 kg"]')!.click();
    await tick();
    expect(text()).not.toContain('avant de changer de magasin');
    await click('Changer de magasin');
    await answer('possible-actions', { foodDrive: [], centers: [{ id: 'north', actions: ['weigh'] }] });
    await answer('stores', [MARKET]);
    expect(text()).toContain('De quel magasin viennent les dons ?');
  });

  it('sends the very same lot again when the answer was lost, so it never counts twice', async () => {
    await weigh('D000214', '12');
    button('Enregistrer ce lot (1 produit)')!.click();
    button('Enregistrer ce lot (1 produit)')!.click();
    await tick();
    const first = sent();
    first.flush(null, lost);
    await tick();
    expect(message()).toContain('ce lot ne sera pas compté deux fois');
    // Nothing of the lot can change any more.
    expect(field()).toBeNull();
    expect(page.querySelector('[aria-label^="Retirer"]')).toBeNull();

    await click('Réessayer d’enregistrer ce lot');
    const second = sent();
    expect(second.request.url).toBe(first.request.url);
    expect(second.request.body).toEqual(first.request.body);
    second.flush({ number: 1 });
    await tick();
    await answer('stores/market/weighings', []);
    expect(text()).toContain('Passage n° 1 enregistré');
  });

  it('keeps the lot on the screen after a refusal, and sends it as a new one', async () => {
    await weigh('D000214', '12');
    await click('Enregistrer ce lot (1 produit)');
    const first = sent();
    first.flush({ code: 'center-entry-completed' }, { status: 422, statusText: 'test' });
    await tick();
    expect(message()).toContain('Rien n’est enregistré');
    expect(message()).toContain('Votre centre a terminé ses saisies.');
    expect(text()).toContain('12 kg');
    await click('Enregistrer ce lot (1 produit)');
    const second = sent();
    expect(second.request.url).not.toBe(first.request.url);
    second.flush({ number: 1 });
    await tick();
    await answer('stores/market/weighings', []);
  });

  it('catches a scan when the keyboard is elsewhere', async () => {
    button('Changer de magasin')!.focus();
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'D', bubbles: true }));
    expect(document.activeElement).toBe(field());
  });
});

describe('the weighings of a store', () => {
  const line = { productId: 'rice', productCode: 'D000214', productFamilyId: 'grains', kilograms: 13 };
  const first = { id: 'one', number: 1, recordedAt: '2027-01-10T08:12:00Z', lines: [line, { ...line, productId: 'gone', productCode: 'D9', kilograms: 7 }] };
  const second = { id: 'two', number: 2, recordedAt: '2027-01-10T09:00:00Z', lines: [line], cancellation: { reason: 'Compté deux fois', at: '2027-01-10T09:05:00Z' } };
  const items = () => [...page.querySelectorAll('li[id^=weighing-]')].map((li) => li.textContent!.replace(/\s+/g, ' '));
  const show = async (actions?: string[]) => {
    await open([MARKET], actions);
    button(actions?.length === 0 ? 'Voir ses pesées' : 'Peser pour ce magasin')!.click();
    await tick();
    button('Oui, c’est ce magasin')?.click();
    await tick();
    await answer('stores/market/weighings', [first, second]);
  };

  it('shows the last one first, and does not count what is cancelled', async () => {
    await show([]);
    expect(items()[0]).toContain('Passage n° 2');
    expect(items()[0]).toContain('Annulé, non compté');
    expect(items()[0]).toContain('Raison : Compté deux fois');
    expect(items()[1]).toContain('Riz long 13 kg');
    // A product that is not in the list any more keeps its code of that day.
    expect(items()[1]).toContain('D9 7 kg');
    expect(text()).toContain('Déjà enregistré pour ce magasin 20 kg');
    expect(page.querySelector('[aria-label*="annuler le passage"]')).toBeNull();
  });

  it('cancels one with a reason, and keeps it in the list', async () => {
    await show();
    page.querySelector<HTMLButtonElement>('[aria-label$="annuler le passage n° 1"]')!.click();
    await tick();
    expect(document.activeElement?.id).toBe('cancel-reason');
    button('Oui, annuler ce passage')!.click();
    await tick();
    expect(text()).toContain('Écrivez ce qui s’est passé.');
    const reason = page.querySelector<HTMLInputElement>('#cancel-reason')!;
    reason.value = 'Mauvais magasin';
    reason.dispatchEvent(new Event('input'));
    await tick();
    button('Oui, annuler ce passage')!.click();
    await tick();
    const post = api.expectOne('/api/weighings/one/cancel');
    expect(post.request.body).toEqual({ reason: 'Mauvais magasin' });
    post.flush(null, { status: 204, statusText: 'test' });
    await tick();
    await answer('stores/market/weighings', [{ ...first, cancellation: { reason: 'Mauvais magasin', at: '2027-01-10T10:00:00Z' } }, second]);
    expect(document.activeElement?.id).toBe('weighing-one');
    expect(text()).toContain('Déjà enregistré pour ce magasin 0 kg');
  });
});
