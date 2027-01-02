import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BASKET_STORE, type Basket, type BasketStore, type QueuedWeighing } from './basket-store.js';
import { CenterWeighing } from './center-weighing.js';
import { WeighingQueue } from './weighing-queue.js';

/** What a real computer does, without a disk. The real one is tried in apps/web-e2e. */
class InMemoryBasketStore implements BasketStore {
  readonly kept = new Map<string, Basket>();
  readonly queues = new Map<string, readonly QueuedWeighing[]>();
  isBroken = false;
  isReadBroken = false;
  /** Set when another tab holds the basket: calling it gives the turn back. */
  otherTab: { leave: () => void } | undefined;

  async open(key: string, onBusy: () => void, until: AbortSignal) {
    if (this.isReadBroken) throw new Error('The saved lot cannot be read.');
    if (this.otherTab) {
      const { otherTab } = this;
      const left = new Promise<void>((resolve) => (otherTab.leave = resolve));
      onBusy();
      await left;
    }
    const kept = this.kept;
    const isBroken = () => this.isBroken;
    const queued = signal(this.queues.get(key) ?? []);
    const change = (items: readonly QueuedWeighing[]) => {
      if (isBroken()) throw new Error('The disk is full.');
      this.queues.set(key, items);
      queued.set(items);
    };
    return {
      queued,
      get isOpen() { return !until.aborted; },
      async enqueue(basket: Basket) {
        change([...queued(), { basket: { ...basket, isInDoubt: true } }]);
        kept.delete(key);
      },
      async acknowledge(id: string) { change(queued().filter(x => x.basket.weighingId !== id)); },
      async refuse(id: string, refusal: string, isConflict: boolean) {
        change(queued().map(x => x.basket.weighingId === id ? { basket: x.basket, refusal, ...(isConflict && { isConflict }) } : x));
      },
      async waitAgain(id: string) { change(queued().map(x => x.basket.weighingId === id ? { basket: x.basket } : x)); },
      async withSendLock(task: () => Promise<void>) { await task(); },
      get basket() {
        return kept.get(key);
      },
      async keep(basket: Basket | undefined) {
        if (isBroken()) {
          throw new Error('The disk is full.');
        }
        if (basket) kept.set(key, basket);
        else kept.delete(key);
      },
    };
  }
}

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
let computer: InMemoryBasketStore;
const pending = () => [...computer.queues.values()].flat();
const passage = (url: string, number: number, cancelled = false, kilograms = 12) => ({
  id: url.split('/').at(-1)!, number, recordedAt: '2027-01-10T12:00:00Z',
  lines: [{ productId: 'rice', productCode: 'D000214', productFamilyId: 'grains', kilograms }],
  ...(cancelled ? { cancellation: { reason: 'Erreur', at: '2027-01-10T12:10:00Z' } } : {}),
});
const tick = async () => { await new Promise((resolve) => setTimeout(resolve)); fixture.detectChanges(); };
const text = () => page.textContent!.replace(/\s+/g, ' ');
const button = (name: string) =>
  [...page.querySelectorAll('button')].find((b) => b.textContent?.replace(/\s+/g, ' ').trim() === name);
const answer = async (path: string, body: object | null, status = 200) => {
  api.expectOne(`/api/food-drives/drive/${path}`).flush(body, { status, statusText: 'test' });
  await tick();
};
async function open(stores: object[] = [MARKET], actions = ['weigh', 'cancel-weighing', 'complete'], owner = 'account') {
  fixture.componentRef.setInput('foodDrive', drive);
  fixture.componentRef.setInput('owner', owner);
  await tick();
  await answer('possible-actions', { foodDrive: [], centers: [{ id: 'north', actions }] });
  await answer('stores', stores);
  await answer('products', [RICE, MILK]);
}

function openPage() {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting(), { provide: BASKET_STORE, useValue: computer }],
  });
  api = TestBed.inject(HttpTestingController);
  fixture = TestBed.createComponent(CenterWeighing);
  focused = [];
  fixture.componentInstance.focused.subscribe((value) => focused.push(value));
  page = fixture.nativeElement;
  document.body.append(page);
}
/** The browser was closed, or the page left: only the computer remembers. */
function openPageAgain() {
  page.remove();
  TestBed.resetTestingModule();
  openPage();
}

beforeEach(() => {
  computer = new InMemoryBasketStore();
  openPage();
});
afterEach(() => { try { api.verify(); } finally { vi.restoreAllMocks(); page.remove(); TestBed.resetTestingModule(); } });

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
    expect(text()).toContain('Lot gardé en attente d’envoi');
    // Nothing of the lot can change any more.
    expect(field()).toBeNull();
    expect(page.querySelector('[aria-label^="Retirer"]')).toBeNull();

    button('Réessayer les envois')!.focus();
    await click('Réessayer les envois');
    const second = sent();
    expect(second.request.url).toBe(first.request.url);
    expect(second.request.body).toEqual(first.request.body);
    second.flush({ number: 1 });
    await tick();
    await answer('stores/market/weighings', [passage(second.request.url, 1)]);
    await answer('stores/market/weighings', []);
    expect(text()).toContain('Passage n° 1 enregistré');
    expect(document.activeElement?.id).toBe('recorded-title');
  });

  it('does not say that everything is confirmed while the next lot is weighed', async () => {
    await weigh('D000214', '12');
    await click('Enregistrer ce lot (1 produit)');
    sent().flush({ number: 1 });
    await tick();
    await answer('stores/market/weighings', []);
    expect(text()).toContain('Envois confirmés par le serveur');
    await click('Du même magasin');
    await weigh('D000418', '7');
    expect(text()).not.toContain('Envois confirmés par le serveur');
  });

  it('keeps a definitively refused lot without sending it again', async () => {
    await weigh('D000214', '12');
    await click('Enregistrer ce lot (1 produit)');
    sent().flush({ code: 'center-entry-completed' }, { status: 422, statusText: 'test' });
    await tick();
    expect(text()).toContain('Votre centre a terminé ses saisies.');
    expect(pending()[0]!.basket.lines[0]!.kilograms).toBe(12);
    expect(button('Réessayer les envois')).toBeUndefined();
    api.expectNone(req => req.method === 'PUT');
  });

  it('sends a refused lot again once its center is reopened, as the very same passage', async () => {
    await weigh('D000214', '12,3');
    await click('Enregistrer ce lot (1 produit)');
    const first = sent();
    first.flush({ code: 'center-entry-completed' }, { status: 422, statusText: 'test' });
    await tick();
    expect(text()).toContain('Riz long 12,3 kg');

    // Still closed: it is refused again, and still here.
    await click('Réessayer ce lot');
    sent().flush({ code: 'center-entry-completed' }, { status: 422, statusText: 'test' });
    await tick();
    expect(pending()[0]!.refusal).toContain('Votre centre a terminé ses saisies.');

    button('Réessayer ce lot')!.focus();
    await click('Réessayer ce lot');
    expect(document.activeElement?.id).toBe('queued-title');
    const second = sent();
    expect(second.request.url).toBe(first.request.url);
    expect(second.request.body).toEqual(first.request.body);
    second.flush({ number: 1 });
    await tick();
    await answer('stores/market/weighings', [passage(second.request.url, 1)]);
    await answer('stores/market/weighings', []);
    expect(pending()).toHaveLength(0);
    expect(text()).toContain('Passage n° 1 enregistré');
    expect(document.activeElement?.id).toBe('recorded-title');
  });

  it('keeps the refusal when the computer cannot write that the lot waits again', async () => {
    await weigh('D000214', '12');
    await click('Enregistrer ce lot (1 produit)');
    sent().flush({ code: 'center-entry-completed' }, { status: 422, statusText: 'test' });
    await tick();
    computer.isBroken = true;
    await click('Réessayer ce lot');
    expect(pending()[0]!.refusal).toBeDefined();
    api.expectNone(req => req.method === 'PUT');
  });

  describe('that was refused, and that somebody abandons', () => {
    const refuse = async (code: string, kilograms = '12') => {
      await weigh('D000214', kilograms);
      await click('Enregistrer ce lot (1 produit)');
      const request = sent();
      request.flush({ code }, { status: 422, statusText: 'test' });
      await tick();
      return request.request.url;
    };

    it('asks first, then checks with the server, and only then forgets it', async () => {
      await refuse('food-drive-entry-closed');
      await click('Abandonner ce lot');
      expect(text()).toContain('Ce qui est écrit ici ne comptera pas');
      expect(document.activeElement?.id).toContain('refused-question-');
      await click('Non, le garder');
      expect(pending()).toHaveLength(1);

      await click('Abandonner ce lot');
      await click('Oui, abandonner ce lot');
      expect(pending()).toHaveLength(1);
      await answer('stores/market/weighings', []);
      await answer('stores/market/weighings', []);
      expect(pending()).toHaveLength(0);
      expect(text()).toContain('Le lot est abandonné : il ne compte pas.');
      expect(text()).toContain('Lot abandonné, non compté.');
      expect(text()).not.toContain('Lot gardé en attente d’envoi');
      expect(document.activeElement?.id).toBe('queue-settled');
    });

    it('keeps it when the server does not answer', async () => {
      await refuse('food-drive-entry-closed');
      await click('Abandonner ce lot');
      await click('Oui, abandonner ce lot');
      await answer('stores/market/weighings', null, 503);
      expect(pending()).toHaveLength(1);
      expect(text()).toContain('Ce lot n’a pas pu être retiré : il reste gardé ici.');
    });

    it('keeps it when the computer cannot write', async () => {
      await refuse('food-drive-entry-closed');
      await click('Abandonner ce lot');
      computer.isBroken = true;
      await click('Oui, abandonner ce lot');
      await answer('stores/market/weighings', []);
      expect(pending()).toHaveLength(1);
      expect(text()).not.toContain('Le lot est abandonné');
      expect(text()).toContain('Ce lot n’a pas pu être retiré');
    });

    it('says that the server had it all along, instead of throwing it away', async () => {
      const url = await refuse('food-drive-entry-closed');
      await click('Abandonner ce lot');
      await click('Oui, abandonner ce lot');
      await answer('stores/market/weighings', [passage(url, 3)]);
      await answer('stores/market/weighings', [passage(url, 3)]);
      expect(pending()).toHaveLength(0);
      expect(text()).toContain('Le serveur avait déjà ce lot : passage n° 3. Rien n’est perdu.');
      expect(text()).not.toContain('abandonné');
    });

    it('does not trust the identity alone: a lot kept before the conflicts were marked', async () => {
      // As the version before kept it: refused for a conflict, and nothing says so.
      const url = await refuse('weighing-already-recorded', '50');
      const [key, [{ basket, refusal }]] = [...computer.queues.entries()][0] as [string, [QueuedWeighing]];
      computer.queues.set(key, [{ basket, refusal: refusal! }]);
      openPageAgain();
      await open();

      await click('Abandonner ce lot');
      await click('Oui, abandonner ce lot');
      await answer('stores/market/weighings', [passage(url, 3, false, 30)]);
      // 50 kg here, 30 kg there: nothing leaves, and nothing says that all is well.
      expect(pending()).toHaveLength(1);
      expect(pending()[0]!.basket.lines[0]!.kilograms).toBe(50);
      expect(text()).not.toContain('Rien n’est perdu');
      expect(text()).toContain('Un passage existe déjà avec un autre contenu');
      expect(text()).toContain('Le passage déjà enregistré ne change pas.');
      expect(document.activeElement?.id).toContain('refused-question-');

      // Asked again, with what is now known.
      await click('Oui, abandonner ce lot');
      await answer('stores/market/weighings', [passage(url, 3, false, 30)]);
      expect(pending()).toHaveLength(0);
      expect(text()).toContain('Le passage n° 3 ne change pas.');
    });

    it('knows the same lot once the server has rounded it up', async () => {
      const url = await refuse('food-drive-entry-closed', '12,3');
      await click('Abandonner ce lot');
      await click('Oui, abandonner ce lot');
      await answer('stores/market/weighings', [passage(url, 3, false, 13)]);
      await answer('stores/market/weighings', [passage(url, 3, false, 13)]);
      expect(text()).toContain('Le serveur avait déjà ce lot : passage n° 3. Rien n’est perdu.');
    });

    it('takes a conflicting copy away, and says that the recorded passage stays', async () => {
      const url = await refuse('weighing-already-recorded');
      await click('Abandonner ce lot');
      expect(text()).toContain('Le passage déjà enregistré ne change pas.');
      await click('Oui, abandonner ce lot');
      await answer('stores/market/weighings', [passage(url, 3, false, 5)]);
      await answer('stores/market/weighings', [passage(url, 3, false, 5)]);
      expect(pending()).toHaveLength(0);
      expect(text()).toContain('Le lot est abandonné : il ne compte pas. Le passage n° 3 ne change pas.');
    });
  });

  it('keeps two offline lots and replays them one at a time when online', async () => {
    const network = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await weigh('D000214', '12');
    await click('Enregistrer ce lot (1 produit)');
    await click('Du même magasin');
    await weigh('D000418', '7');
    await click('Enregistrer ce lot (1 produit)');
    expect(pending()).toHaveLength(2);
    expect(computer.kept.size).toBe(0);
    api.expectNone(req => req.method === 'PUT');
    network.mockReturnValue(true);
    window.dispatchEvent(new Event('online'));
    await tick();
    const [one, two] = pending();
    const first = sent();
    expect(first.request.url).toContain(one!.basket.weighingId);
    first.flush({ number: 1 });
    await tick();
    await answer('stores/market/weighings', [passage(first.request.url, 1)]);
    const second = sent();
    expect(second.request.url).toContain(two!.basket.weighingId);
    // The first acknowledgement refreshes the selected store's history.
    await answer('stores/market/weighings', []);
    second.flush({ number: 2 });
    await tick();
    await answer('stores/market/weighings', [passage(second.request.url, 2)]);
    await answer('stores/market/weighings', []);
    expect(pending()).toHaveLength(0);
  });

  it('stops the current sender immediately when the session changes', async () => {
    const currentOwner = signal<string | undefined>('account');
    fixture.componentRef.setInput('currentOwner', () => currentOwner());
    await tick();
    const dispose = vi.spyOn(WeighingQueue.prototype, 'dispose');
    await weigh('D000214', '12');
    await click('Enregistrer ce lot (1 produit)');
    sent().error(new ProgressEvent('error'));
    await tick();
    currentOwner.set(undefined);
    await tick();
    expect(dispose).toHaveBeenCalledOnce();
    expect(pending()).toHaveLength(1);
    api.expectNone(req => req.method === 'PUT');
  });

  it('catches a scan when the keyboard is elsewhere', async () => {
    button('Changer de magasin')!.focus();
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'D', bubbles: true }));
    expect(document.activeElement).toBe(field());
  });
});

describe('a lot that is left before it is recorded', () => {
  const field = () => page.querySelector<HTMLInputElement>('#weighing-field')!;
  const enter = async (typed: string) => {
    field().value = typed;
    field().form!.requestSubmit();
    await tick();
  };
  const click = async (name: string) => { button(name)!.click(); await tick(); };
  const sent = () => api.expectOne(({ url }) => url.startsWith('/api/food-drives/drive/stores/market/weighings/'));
  const start = async () => {
    await open();
    await click('Peser pour ce magasin');
    await click('Oui, c’est ce magasin');
    await answer('stores/market/weighings', []);
  };

  it('does not send a saved editable lot until its in-doubt state is durable', async () => {
    await start();
    await enter('D000214');
    await enter('12');
    const before = [...computer.kept.values()][0]!;
    expect(before.isInDoubt).toBe(false);

    computer.isBroken = true;
    await click('Enregistrer ce lot (1 produit)');
    api.expectNone(({ url }) => url.startsWith('/api/food-drives/drive/stores/market/weighings/'));
    expect(text()).toContain('Impossible de préparer l’envoi de ce lot');
    expect([...computer.kept.values()][0]).toEqual(before);

    computer.isBroken = false;
    await click('Enregistrer ce lot (1 produit)');
    const request = sent();
    expect(request.request.url).toContain(before.weighingId);
    expect(pending()[0]!.basket.isInDoubt).toBe(true);
    expect(computer.kept.size).toBe(0);
    request.error(new ProgressEvent('error'));
    await tick();

    openPageAgain();
    await open();
    expect(field()).toBeNull();
    const retry = sent();
    expect(retry.request.url).toBe(request.request.url);
    retry.flush({ number: 1 });
    await tick();
    await answer('stores/market/weighings', [passage(retry.request.url, 1)]);
    expect(pending()).toHaveLength(0);
  });

  it('never starts a new lot while the previous local lot cannot be read', async () => {
    await start();
    await enter('D000214');
    await enter('12');
    const before = [...computer.kept.values()][0]!;
    openPageAgain();
    computer.isReadBroken = true;
    await open();

    expect(text()).toContain('Impossible de lire le lot gardé sur cet ordinateur');
    expect(button('Peser pour ce magasin')).toBeUndefined();
    expect(field()).toBeNull();
    expect([...computer.kept.values()][0]).toEqual(before);

    computer.isReadBroken = false;
    await click('Réessayer la lecture du lot');
    await answer('stores/market/weighings', []);
    expect(text()).toContain('Voici le lot que vous aviez commencé.');
    expect(text()).toContain('12 kg');
    expect([...computer.kept.values()][0]).toEqual(before);
  });

  it('comes back with its store, its lines and its identity', async () => {
    await start();
    await enter('D000214');
    await enter('12,3');
    await enter('D000418');
    await enter('7');
    expect(text()).toContain('Gardé sur cet ordinateur');
    const { weighingId } = [...computer.kept.values()][0]!;

    openPageAgain();
    await open();
    await answer('stores/market/weighings', []);
    expect(text()).toContain('Voici le lot que vous aviez commencé.');
    expect(text()).toContain('Vous pesez pour');
    expect(focused.at(-1)).toBe(true);
    await click('Enregistrer ce lot (2 produits)');
    const request = sent();
    expect(request.request.url).toContain(weighingId);
    expect(request.request.body).toEqual({
      lines: [{ productId: 'rice', kilograms: 12.3 }, { productId: 'milk', kilograms: 7 }],
    });
    request.flush({ number: 1 });
    await tick();
    await answer('stores/market/weighings', []);

    // Recorded: nothing comes back, neither here nor after another opening.
    expect(computer.kept.size).toBe(0);
    await click('D’un autre magasin');
    await answer('possible-actions', { foodDrive: [], centers: [{ id: 'north', actions: ['weigh'] }] });
    await answer('stores', [MARKET]);
    await click('Peser pour ce magasin');
    await click('Oui, c’est ce magasin');
    await answer('stores/market/weighings', []);
    expect(text()).toContain('Rien pour l’instant. Chaque produit pesé');
  });

  it('does not change any more once it was sent, even after the browser was closed', async () => {
    await start();
    await enter('D000214');
    await enter('12');
    await click('Enregistrer ce lot (1 produit)');
    const first = sent().request.url;

    openPageAgain();
    // The entries were closed meanwhile: the server may still have kept this lot.
    await open([MARKET], []);
    expect(field()).toBeNull();
    const second = sent();
    expect(second.request.url).toBe(first);
    second.flush({ number: 4 });
    await tick();
    await answer('stores/market/weighings', [passage(first, 4, true)]);
    expect(pending()).toHaveLength(0);
    expect(text()).toContain('Passage n° 4 déjà annulé');
    expect(button('Peser pour ce magasin')).toBeUndefined();
  });

  it('stays in doubt when a refusal says nothing of the lot', async () => {
    await start();
    await enter('D000214');
    await enter('12');
    await click('Enregistrer ce lot (1 produit)');
    sent().error(new ProgressEvent('error'));
    await tick();
    await click('Réessayer les envois');
    sent().flush({ code: 'not-signed-in' }, { status: 401, statusText: 'test' });
    await tick();
    expect(pending()[0]!.refusal).toBeUndefined();
    await click('Réessayer les envois');
    sent().flush({ code: 'food-drive-entry-closed' }, { status: 422, statusText: 'test' });
    await tick();
    expect(pending()[0]!.refusal).toContain('La saisie est terminée');
  });

  it('keeps a conflicting lot for verification without changing its identity', async () => {
    await start();
    await enter('D000214');
    await enter('12');
    await click('Enregistrer ce lot (1 produit)');
    const first = sent();
    first.flush({ code: 'weighing-already-recorded' }, { status: 422, statusText: 'test' });
    await tick();
    expect(text()).toContain('Un passage existe déjà avec un autre contenu');
    // The same lot would be refused for ever.
    expect(button('Réessayer ce lot')).toBeUndefined();
    expect(first.request.url).toContain(pending()[0]!.basket.weighingId);
    expect(pending()[0]!.basket.lines[0]!.kilograms).toBe(12);
  });

  /** The server has the lot already, with something else in it. */
  const sendRecordedOtherwise = async () => {
    computer.isBroken = true;
    await start();
    await enter('D000214');
    await enter('12');
    await enter('D000418');
    await enter('7');
    await click('Enregistrer ce lot (2 produits)');
    const first = sent();
    first.flush({ code: 'weighing-already-recorded' }, { status: 422, statusText: 'test' });
    await tick();
    // The list is read again: it may be older than this weighing.
    await answer('stores/market/weighings', []);
    return first.request.url;
  };

  it('says that the server has it with another content', async () => {
    await sendRecordedOtherwise();
    expect(text()).toContain('Un passage est déjà enregistré pour ce lot, avec un autre contenu.');
    expect(text()).not.toContain('Rien n’est enregistré');
  });

  it('gives a new identity to what is left once a line is taken out', async () => {
    const first = await sendRecordedOtherwise();
    page.querySelector<HTMLButtonElement>('button[aria-label^="Retirer Riz"]')!.click();
    await tick();
    await click('Enregistrer ce lot (1 produit)');
    const second = sent();
    expect(second.request.url).not.toBe(first);
    second.flush({ number: 2 });
    await tick();
    await answer('stores/market/weighings', []);
    expect(text()).toContain('Passage n° 2 enregistré');
  });

  it('stays hidden from another account of the same computer', async () => {
    await start();
    await enter('D000214');
    await enter('12');
    openPageAgain();
    await open([MARKET], ['weigh'], 'another-account');
    expect(text()).toContain('De quel magasin viennent les dons ?');
    expect(computer.kept.size).toBe(1);
  });

  it('does not send an offline queue for a different account after reopening', async () => {
    const network = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    await start();
    await enter('D000214');
    await enter('12');
    await click('Enregistrer ce lot (1 produit)');
    expect(pending()).toHaveLength(1);
    openPageAgain();
    network.mockReturnValue(true);
    await open([MARKET], ['weigh'], 'another-account');
    expect(text()).not.toContain('Passages en attente d’envoi');
    api.expectNone(req => req.method === 'PUT');
    expect(pending()).toHaveLength(1);
  });

  it('never says that it is kept when it is not', async () => {
    computer.isBroken = true;
    await start();
    await enter('D000214');
    await enter('12');
    expect(text()).not.toContain('Gardé sur cet ordinateur');
    expect(text()).toContain('Cet ordinateur ne peut pas garder ce lot');
    // It can still be recorded.
    await click('Enregistrer ce lot (1 produit)');
    sent().flush({ number: 1 });
    await tick();
    await answer('stores/market/weighings', []);
    expect(text()).toContain('Passage n° 1 enregistré');
  });

  it('is weighed in one tab at a time', async () => {
    computer.otherTab = { leave: () => undefined };
    await open();
    expect(text()).toContain('Une pesée est déjà ouverte dans un autre onglet');
    expect(button('Peser pour ce magasin')).toBeUndefined();
    await click('Voir ses pesées');
    await answer('stores/market/weighings', []);
    expect(field()).toBeNull();
    computer.otherTab.leave();
    await tick();
    expect(text()).not.toContain('autre onglet');
    expect(field()).not.toBeNull();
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
