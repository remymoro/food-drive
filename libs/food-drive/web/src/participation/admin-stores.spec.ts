import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AdminStores } from './admin-stores.js';

let api: HttpTestingController;
let fixture: ComponentFixture<AdminStores>;
let page: HTMLElement;

const address = { street: '12 rue des Lilas', postalCode: '47000', city: 'Agen' };
const tick = async () => {
  await new Promise((resolve) => setTimeout(resolve));
  fixture.detectChanges();
};
const button = (text: string) =>
  [...page.querySelectorAll('button')].find((b) => b.textContent?.trim() === text);
const answer = async (url: string, body: object | null, status = 200) => {
  api.expectOne(url).flush(body, { status, statusText: 'test' });
  await tick();
};

async function openStores(canCorrect = true, actions = canCorrect ? ['correct-store-answer'] : []) {
  fixture.componentRef.setInput('foodDriveId', 'drive');
  fixture.componentRef.setInput('actions', actions);
  fixture.detectChanges();
  await tick();

  await answer('/api/food-drives/drive/stores', [
    {
      id: 'store-1',
      name: 'Marché du Centre',
      address,
      centerId: 'north',
      status: 'participates',
      answeredAt: '2027-09-01T10:00:00Z',
      weighings: 0,
      kilograms: 0,
    },
  ]);
  await answer('/api/food-drives/drive/unanswered-stores', [
    { id: 'store-2', name: 'Épicerie du Sud', address, centerId: 'south' },
  ]);
  await answer('/api/centers', [
    { id: 'north', name: 'Centre Nord' },
    { id: 'south', name: 'Centre Sud' },
  ]);
}

beforeEach(async () => {
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
  api = TestBed.inject(HttpTestingController);
  fixture = TestBed.createComponent(AdminStores);
  page = fixture.nativeElement;
  document.body.append(page);
});
afterEach(() => {
  try {
    api.verify();
  } finally {
    page.remove();
    TestBed.resetTestingModule();
  }
});

describe('AdminStores', () => {
  it('shows stores across all centers with answers and dates', async () => {
    await openStores(false);

    expect(page.textContent).toContain('Marché du Centre');
    expect(page.textContent).toContain('Centre Nord');
    expect(page.textContent).toContain('Épicerie du Sud');
    expect(page.textContent).toContain('Centre Sud');
    expect(button('Corriger la réponse')).toBeUndefined();
  });

  it('requires a reason before sending a correction, then posts it and preserves input on refusal', async () => {
    await openStores(true);

    const market = [...page.querySelectorAll('li')].find((row) => row.textContent?.includes('Marché du Centre'))!;
    [...market.querySelectorAll('button')].find((item) => item.textContent?.trim() === 'Corriger la réponse')!.click();
    await tick();

    button('Enregistrer la correction')!.click();
    await tick();
    expect(document.activeElement?.id).toBe('action-reason');
    expect(page.textContent).toContain('Écrivez la raison de la correction.');

    const reasonInput = page.querySelector<HTMLInputElement>('#action-reason')!;
    reasonInput.value = 'Fermé pour travaux';
    reasonInput.dispatchEvent(new Event('input'));
    await tick();

    button('Enregistrer la correction')!.click();
    await tick();

    const post = api.expectOne('/api/food-drives/drive/stores/store-1/correction');
    expect(post.request.method).toBe('POST');
    expect(post.request.body).toEqual({
      participates: false,
      reason: 'Fermé pour travaux',
    });
    post.flush({ code: 'food-drive-not-in-preparation' }, { status: 422, statusText: 'refused' });
    await tick();

    expect(page.querySelector<HTMLInputElement>('#action-reason')!.value).toBe(
      'Fermé pour travaux',
    );
    expect(page.textContent).toContain('collecte n’est plus en préparation');
  });

  it('prevents double submission and ignores late correction responses after food drive switch', async () => {
    await openStores(true);

    const market = [...page.querySelectorAll('li')].find((row) => row.textContent?.includes('Marché du Centre'))!;
    [...market.querySelectorAll('button')].find((item) => item.textContent?.trim() === 'Corriger la réponse')!.click();
    await tick();
    const reasonInput = page.querySelector<HTMLInputElement>('#action-reason')!;
    reasonInput.value = 'Fermé pour travaux';
    reasonInput.dispatchEvent(new Event('input'));
    await tick();

    button('Enregistrer la correction')!.click();
    button('Enregistrer la correction')!.click();
    await tick();

    const post = api.expectOne('/api/food-drives/drive/stores/store-1/correction');

    fixture.componentRef.setInput('foodDriveId', 'drive-2');
    fixture.detectChanges();
    await tick();
    await answer('/api/food-drives/drive-2/stores', []);
    await answer('/api/food-drives/drive-2/unanswered-stores', []);

    post.flush(null, { status: 204, statusText: 'ok' });
    await tick();

    expect(page.textContent).not.toContain('Réponse corrigée.');
  });

  it('keeps the list during the reload, and confirms in the card of the corrected store', async () => {
    await openStores(true);
    const card = [...page.querySelectorAll('li')].find((row) => row.textContent?.includes('Marché du Centre'))!;
    const inCard = (text: string) =>
      [...card.querySelectorAll('button')].find((item) => item.textContent?.trim() === text);
    inCard('Corriger la réponse')!.click();
    await tick();
    const reasonInput = card.querySelector<HTMLInputElement>('#action-reason')!;
    reasonInput.value = 'Fermé pour travaux';
    reasonInput.dispatchEvent(new Event('input'));
    await tick();
    inCard('Enregistrer la correction')!.click();
    await tick();
    await answer('/api/food-drives/drive/stores/store-1/correction', null, 204);
    await tick();

    // The three reads are on their way: nothing leaves the screen.
    expect(page.contains(card)).toBe(true);
    expect(page.textContent).toContain('Épicerie du Sud');
    expect(page.textContent).not.toContain('Chargement des magasins…');
    expect(card.textContent).toContain('Réponse corrigée.');
    expect(document.activeElement).toBe(inCard('Corriger la réponse'));

    // One read arrives before the other: no half-updated list.
    await answer('/api/food-drives/drive/unanswered-stores', []);
    expect(page.textContent).toContain('Épicerie du Sud');
    await answer('/api/food-drives/drive/stores', [
      { id: 'store-1', name: 'Marché du Centre', address, centerId: 'north', status: 'declines', weighings: 0, kilograms: 0 },
      { id: 'store-2', name: 'Épicerie du Sud', address, centerId: 'south', status: 'unanswered', weighings: 0, kilograms: 0 },
    ]);
    await answer('/api/centers', [
      { id: 'north', name: 'Centre Nord' },
      { id: 'south', name: 'Centre Sud' },
    ]);
    expect(page.contains(card)).toBe(true);
    expect(card.textContent).toContain('Ne participe pas');
    expect(document.activeElement).toBe(inCard('Corriger la réponse'));
  });

  it('gives a store to another center, for this food drive, and keeps its answer', async () => {
    await openStores(true, ['correct-store-answer', 'reassign-store']);
    const card = [...page.querySelectorAll('li')].find((row) => row.textContent?.includes('Marché du Centre'))!;
    const inCard = (text: string) =>
      [...card.querySelectorAll('button')].find((item) => item.textContent?.trim() === text);
    inCard('Confier à un autre centre')!.click();
    await tick();
    expect(card.textContent).toContain('pour cette collecte seulement');

    // Its own center is not a choice, and nothing is sent without one.
    const select = card.querySelector('select')!;
    expect(document.activeElement).toBe(select);
    expect([...select.options].map((option) => option.text)).toEqual(['Choisissez un centre', 'Centre Sud']);
    inCard('Confier le magasin')!.click();
    await tick();
    expect(card.textContent).toContain('Choisissez le centre qui s’en occupe.');

    select.value = 'south';
    select.dispatchEvent(new Event('change'));
    select.dispatchEvent(new Event('input'));
    await tick();
    inCard('Confier le magasin')!.click();
    await tick();
    const post = api.expectOne('/api/food-drives/drive/stores/store-1/reassignment');
    expect(post.request.method).toBe('POST');
    expect(post.request.body).toEqual({ toCenterId: 'south' });
    post.flush(null, { status: 204, statusText: 'ok' });
    await tick();
    expect(card.textContent).toContain('Magasin confié à Centre Sud.');
    expect(document.activeElement).toBe(inCard('Confier à un autre centre'));
    for (const url of ['/api/food-drives/drive/stores', '/api/food-drives/drive/unanswered-stores', '/api/centers']) {
      await answer(url, []);
    }
  });

  it('opens one form at a time', async () => {
    await openStores(true, ['correct-store-answer', 'reassign-store']);
    [...page.querySelectorAll('button')].find((item) => item.textContent?.trim() === 'Confier à un autre centre')!.click();
    await tick();
    expect(page.querySelectorAll('form')).toHaveLength(1);
    const others = [...page.querySelectorAll('button')].filter((item) =>
      ['Confier à un autre centre', 'Corriger la réponse'].includes(item.textContent!.trim()));
    expect(others.length).toBeGreaterThan(0);
    expect(others.every((item) => item.disabled)).toBe(true);
  });

  const running = ['add-store', 'remove-store'];
  const labels = (card: Element) => [...card.querySelectorAll('button')].map((item) => item.textContent!.trim());
  const cardOf = (name: string) => [...page.querySelectorAll('li')].find((row) => row.textContent?.includes(name))!;
  const click = async (card: Element, text: string) => {
    [...card.querySelectorAll('button')].find((item) => item.textContent?.trim() === text)!.click();
    await tick();
  };
  const sayWhy = async (card: Element, reason: string) => {
    const input = card.querySelector<HTMLInputElement>('#action-reason')!;
    input.value = reason;
    input.dispatchEvent(new Event('input'));
    await tick();
  };

  it('adds a forgotten store during the food drive, with a reason', async () => {
    await openStores(true, running);
    const card = cardOf('Épicerie du Sud');
    expect(labels(card)).toEqual(['Ajouter à la collecte']);
    await click(card, 'Ajouter à la collecte');
    await click(card, 'Ajouter le magasin');
    expect(card.textContent).toContain('Écrivez pourquoi ce magasin est ajouté.');
    await sayWhy(card, 'Oublié au recensement');
    await click(card, 'Ajouter le magasin');
    const post = api.expectOne('/api/food-drives/drive/stores/store-2/addition');
    expect(post.request.body).toEqual({ reason: 'Oublié au recensement' });
    post.flush(null, { status: 204, statusText: 'ok' });
    await tick();
    expect(card.textContent).toContain('Magasin ajouté à la collecte.');
    // The button that was used is about to leave: the card itself keeps the keyboard.
    expect(document.activeElement).toBe(card);
    for (const url of ['/api/food-drives/drive/stores', '/api/food-drives/drive/unanswered-stores', '/api/centers']) {
      await answer(url, []);
    }
  });

  it('removes a store with a reason, and explains a refusal without losing it', async () => {
    await openStores(true, running);
    const card = cardOf('Marché du Centre');
    expect(labels(card)).toEqual(['Retirer de la collecte']);
    await click(card, 'Retirer de la collecte');
    await sayWhy(card, 'Le magasin a fermé');
    await click(card, 'Retirer le magasin');
    await answer('/api/food-drives/drive/stores/store-1/removal', { code: 'store-with-weighing' }, 422);
    expect(card.querySelector('[role=alert]')!.textContent).toContain('Des dons sont déjà pesés pour ce magasin');
    expect(card.querySelector<HTMLInputElement>('#action-reason')!.value).toBe('Le magasin a fermé');
  });

  it('does not offer to remove a store that has a weighing', async () => {
    fixture.componentRef.setInput('foodDriveId', 'drive');
    fixture.componentRef.setInput('actions', running);
    fixture.detectChanges();
    await tick();
    await answer('/api/food-drives/drive/stores', [
      { id: 'store-1', name: 'Marché du Centre', address, centerId: 'north', status: 'participates', weighings: 1, kilograms: 12 },
    ]);
    await answer('/api/food-drives/drive/unanswered-stores', []);
    await answer('/api/centers', []);
    expect(labels(cardOf('Marché du Centre'))).toEqual([]);
  });

  it.each([
    ['center-entry-completed', 'Ce centre a terminé ses saisies. Il faut d’abord le rouvrir.'],
    ['store-already-participating', 'Ce magasin participe déjà.'],
    ['food-drive-not-running', 'La collecte n’est pas en cours.'],
  ])('explains why a store cannot be added: %s', async (code, message) => {
    await openStores(true, running);
    const card = cardOf('Épicerie du Sud');
    await click(card, 'Ajouter à la collecte');
    await sayWhy(card, 'Oublié');
    await click(card, 'Ajouter le magasin');
    await answer('/api/food-drives/drive/stores/store-2/addition', { code }, 422);
    expect(card.querySelector('[role=alert]')!.textContent).toContain(message);
  });
});
