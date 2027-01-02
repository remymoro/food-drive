import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CenterFoodDrives } from './center-food-drives.js';

let api: HttpTestingController;
let fixture: ComponentFixture<CenterFoodDrives>;
let page: HTMLElement;

const drive = {
  id: 'drive',
  name: 'Collecte 2027',
  startDay: '2027-10-01',
  endDay: '2027-10-03',
  status: 'preparation',
  closureRequested: false,
};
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

async function openDrive(actions: string[] = ['answer-for-store', 'validate-store-list']) {
  await answer('/api/food-drives', [drive]);
  button('Collecte 2027')!.click();
  await tick();
  await answer('/api/food-drives/drive/possible-actions', {
    foodDrive: [],
    centers: [{ id: 'north', actions }],
  });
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
    { id: 'store-2', name: 'Épicerie du Coin', address, centerId: 'north' },
  ]);
  await answer('/api/food-drives/drive/store-lists', [{ centerId: 'north', name: 'Centre Nord' }]);
}

beforeEach(async () => {
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
  api = TestBed.inject(HttpTestingController);
  fixture = TestBed.createComponent(CenterFoodDrives);
  page = fixture.nativeElement;
  document.body.append(page);
  fixture.detectChanges();
  await tick();
});
afterEach(() => {
  try {
    api.verify();
  } finally {
    page.remove();
    TestBed.resetTestingModule();
  }
});

describe('CenterFoodDrives', () => {
  it('merges the stores, and validates the list once every store has an answer', async () => {
    await openDrive(['answer-for-store']);

    expect(page.textContent).toContain('Marché du Centre');
    expect(page.textContent).toContain('12 rue des Lilas, 47000 Agen');
    expect(page.textContent).toContain('Épicerie du Coin');
    expect(page.textContent).toContain('1 magasin(s) n’ont pas encore répondu');
    expect(button('Valider ma liste de magasins')?.disabled).toBe(true);

    button('Ne participe pas')!.click();
    await tick();
    const store = { address, centerId: 'north', answeredAt: '2027-09-01T10:00:00Z', weighings: 0, kilograms: 0 };
    await answer('/api/food-drives/drive/stores/store-2/participation', null, 204);
    await answer('/api/food-drives/drive/possible-actions', {
      foodDrive: [],
      centers: [{ id: 'north', actions: ['answer-for-store', 'validate-store-list'] }],
    });
    await answer('/api/food-drives/drive/stores', [
      { ...store, id: 'store-1', name: 'Marché du Centre', status: 'participates' },
      { ...store, id: 'store-2', name: 'Épicerie du Coin', status: 'declines' },
    ]);
    await answer('/api/food-drives/drive/unanswered-stores', []);
    await answer('/api/food-drives/drive/store-lists', [{ centerId: 'north', name: 'Centre Nord' }]);
    expect(page.textContent).toContain('Tous vos magasins ont une réponse');

    button('Valider ma liste de magasins')!.click();
    await tick();

    const request = api.expectOne('/api/food-drives/drive/store-list/validate');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({});
    request.flush(null, { status: 204, statusText: 'ok' });
    await tick();

    await answer('/api/food-drives/drive/possible-actions', {
      foodDrive: [],
      centers: [{ id: 'north', actions: [] }],
    });
    await answer('/api/food-drives/drive/store-lists', [
      { centerId: 'north', name: 'Centre Nord', validatedAt: '2027-09-02T11:00:00Z' },
    ]);

    expect(page.textContent).toContain('Liste de magasins validée.');
    expect(button('Valider ma liste de magasins')).toBeUndefined();
    expect(button('Participe')).toBeUndefined();
    expect(page.textContent).toContain('demandez à l’administrateur');
  });

  it('offers no button for an answer that was already validated', async () => {
    await answer('/api/food-drives', [drive]);
    button('Collecte 2027')!.click();
    await tick();
    await answer('/api/food-drives/drive/possible-actions', {
      foodDrive: [],
      centers: [{ id: 'north', actions: ['answer-for-store'] }],
    });
    await answer('/api/food-drives/drive/stores', [
      {
        id: 'store-1',
        name: 'Marché du Centre',
        address,
        centerId: 'north',
        status: 'participates',
        answeredAt: '2027-09-01T10:00:00Z',
        answerClosed: true,
        weighings: 0,
        kilograms: 0,
      },
    ]);
    await answer('/api/food-drives/drive/unanswered-stores', [
      { id: 'store-2', name: 'Épicerie du Coin', address, centerId: 'north' },
    ]);
    await answer('/api/food-drives/drive/store-lists', [{ centerId: 'north', name: 'Centre Nord' }]);

    const cardOf = (name: string) =>
      [...page.querySelectorAll('li')].find((li) => li.querySelector('fd-store-identity')?.textContent?.includes(name))!;
    expect(cardOf('Marché du Centre').querySelectorAll('button')).toHaveLength(0);
    expect(cardOf('Marché du Centre').textContent).toContain('demandez à l’administrateur');
    expect(cardOf('Épicerie du Coin').querySelectorAll('button')).toHaveLength(2);
  });

  it('sends participation answers once per click and explains refusals', async () => {
    await openDrive();

    const declineButtons = [...page.querySelectorAll('button')].filter(
      (b) => b.textContent?.trim() === 'Ne participe pas',
    );
    const row = [...page.querySelectorAll('li')].find((item) => item.textContent?.includes('Épicerie du Coin'))!;
    declineButtons.find((button) => row.contains(button))!.click();
    await tick();

    const put = api.expectOne('/api/food-drives/drive/stores/store-2/participation');
    expect(put.request.method).toBe('PUT');
    expect(put.request.body).toEqual({ participates: false });
    put.flush({ code: 'food-drive-not-in-preparation' }, { status: 422, statusText: 'refused' });
    await tick();

    await answer('/api/food-drives/drive/possible-actions', {
      foodDrive: [],
      centers: [{ id: 'north', actions: [] }],
    });
    expect(row.textContent).toContain('collecte n’est plus en préparation');
    expect(page.querySelector('section > [role=alert]')).toBeNull();
    expect(button('Participe')).toBeUndefined();
  });

  it('keeps the last store and its focused button during staggered list and action reloads', async () => {
    await openDrive();
    const rows = [...page.querySelectorAll('fd-store-identity')];
    const row = rows.at(-1)!.closest('li')!;
    const control = [...row.querySelectorAll('button')].find((item) => item.textContent?.trim() === 'Ne participe pas')!;
    control.focus();
    control.click();
    await tick();
    const put = api.expectOne('/api/food-drives/drive/stores/store-1/participation');
    put.flush(null, { status: 204, statusText: 'ok' });
    await tick();

    expect(page.contains(control)).toBe(true);
    expect(document.activeElement).toBe(control);
    expect(page.textContent).not.toContain('Chargement des magasins…');
    expect(row.textContent).toContain('Réponse enregistrée.');
    await answer('/api/food-drives/drive/unanswered-stores', [
      { id: 'store-2', name: 'Épicerie du Coin', address, centerId: 'north' },
    ]);
    expect(page.contains(control)).toBe(true);
    await answer('/api/food-drives/drive/stores', [
      { id: 'store-1', name: 'Marché du Centre', address, centerId: 'north', status: 'declines',
        answeredAt: '2027-09-01T10:00:00Z', weighings: 0, kilograms: 0 },
    ]);
    await answer('/api/food-drives/drive/possible-actions', {
      foodDrive: [], centers: [{ id: 'north', actions: ['answer-for-store', 'validate-store-list'] }],
    });
    await answer('/api/food-drives/drive/store-lists', [{ centerId: 'north', name: 'Centre Nord' }]);
    expect(document.activeElement).toBe(control);
    expect(row.textContent).toContain('Réponse enregistrée.');
    expect(control.getAttribute('aria-pressed')).toBe('true');
  });

  it('never claims all stores answered or allows validation while lists are loading or errored', async () => {
    await answer('/api/food-drives', [drive]);
    button('Collecte 2027')!.click();
    await tick();

    await answer('/api/food-drives/drive/possible-actions', {
      foodDrive: [],
      centers: [{ id: 'north', actions: ['validate-store-list'] }],
    });
    await answer('/api/food-drives/drive/store-lists', [{ centerId: 'north', name: 'Centre Nord' }]);

    expect(page.textContent).not.toContain('Tous vos magasins ont une réponse');
    expect(button('Valider ma liste de magasins')?.disabled).toBe(true);

    await answer('/api/food-drives/drive/stores', [], 503);
    await answer('/api/food-drives/drive/unanswered-stores', []);

    expect(page.textContent).not.toContain('Tous vos magasins ont une réponse');
    expect(button('Valider ma liste de magasins')?.disabled).toBe(true);
    expect(api.match('/api/food-drives/drive/store-list/validate')).toHaveLength(0);
  });

  it('tracks simultaneous store commands independently and ignores late responses after switching food drive', async () => {
    const secondDrive = { ...drive, id: 'drive-2', name: 'Collecte 2028', startDay: '2028-10-01', endDay: '2028-10-03' };
    await answer('/api/food-drives', [drive, secondDrive]);
    button('Collecte 2027')!.click();
    await tick();
    await answer('/api/food-drives/drive/possible-actions', {
      foodDrive: [],
      centers: [{ id: 'north', actions: ['answer-for-store'] }],
    });
    await answer('/api/food-drives/drive/stores', [
      { id: 'store-1', name: 'Marché du Centre', address, centerId: 'north', status: 'unanswered', weighings: 0, kilograms: 0 },
    ]);
    await answer('/api/food-drives/drive/unanswered-stores', [
      { id: 'store-2', name: 'Épicerie du Coin', address, centerId: 'north' },
    ]);
    await answer('/api/food-drives/drive/store-lists', [{ centerId: 'north', name: 'Centre Nord' }]);

    const participateButtons = [...page.querySelectorAll('button')].filter(
      (b) => b.textContent?.trim() === 'Participe',
    );
    participateButtons[0]!.click();
    participateButtons[1]!.click();
    await tick();

    // Both store-1 and store-2 can be in flight, while a second click on store-1 is blocked.
    participateButtons[0]!.click();
    await tick();

    const put1 = api.expectOne('/api/food-drives/drive/stores/store-1/participation');
    const put2 = api.expectOne('/api/food-drives/drive/stores/store-2/participation');

    // Switch to drive-2 before drive-1 responses arrive.
    button('Collecte 2028')!.click();
    await tick();
    await answer('/api/food-drives/drive-2/possible-actions', { foodDrive: [], centers: [{ id: 'north', actions: [] }] });
    await answer('/api/food-drives/drive-2/stores', []);
    await answer('/api/food-drives/drive-2/unanswered-stores', []);
    await answer('/api/food-drives/drive-2/store-lists', [{ centerId: 'north', name: 'Centre Nord' }]);

    put1.flush(null, { status: 204, statusText: 'ok' });
    put2.flush({ code: 'food-drive-not-in-preparation' }, { status: 422, statusText: 'refused' });
    await tick();

    expect(page.textContent).not.toContain('Réponse enregistrée.');
    expect(page.textContent).not.toContain('collecte n’est plus en préparation');
  });

  it('prevents double validation on a food drive when switching between food drives mid-flight', async () => {
    const secondDrive = { ...drive, id: 'drive-2', name: 'Collecte 2028', startDay: '2028-10-01', endDay: '2028-10-03' };
    await answer('/api/food-drives', [drive, secondDrive]);
    button('Collecte 2027')!.click();
    await tick();
    await answer('/api/food-drives/drive/possible-actions', {
      foodDrive: [],
      centers: [{ id: 'north', actions: ['validate-store-list'] }],
    });
    await answer('/api/food-drives/drive/stores', []);
    await answer('/api/food-drives/drive/unanswered-stores', []);
    await answer('/api/food-drives/drive/store-lists', [{ centerId: 'north', name: 'Centre Nord' }]);

    button('Valider ma liste de magasins')!.click();
    await tick();
    const validate1 = api.expectOne('/api/food-drives/drive/store-list/validate');

    button('Collecte 2028')!.click();
    await tick();
    await answer('/api/food-drives/drive-2/possible-actions', {
      foodDrive: [],
      centers: [{ id: 'north', actions: ['validate-store-list'] }],
    });
    await answer('/api/food-drives/drive-2/stores', []);
    await answer('/api/food-drives/drive-2/unanswered-stores', []);
    await answer('/api/food-drives/drive-2/store-lists', [{ centerId: 'north', name: 'Centre Nord' }]);

    button('Valider ma liste de magasins')!.click();
    await tick();
    const validate2 = api.expectOne('/api/food-drives/drive-2/store-list/validate');

    // Switch back to drive-1 while both validations are in flight, and finish drive-2 first.
    button('Collecte 2027')!.click();
    await tick();
    await answer('/api/food-drives/drive/possible-actions', {
      foodDrive: [],
      centers: [{ id: 'north', actions: ['validate-store-list'] }],
    });
    await answer('/api/food-drives/drive/stores', []);
    await answer('/api/food-drives/drive/unanswered-stores', []);
    await answer('/api/food-drives/drive/store-lists', [{ centerId: 'north', name: 'Centre Nord' }]);

    validate2.flush(null, { status: 204, statusText: 'ok' });
    await tick();

    // drive-1 must still be locked as validating!
    expect(button('Validation en cours…')?.disabled).toBe(true);
    expect(api.match('/api/food-drives/drive/store-list/validate')).toHaveLength(0);

    validate1.flush(null, { status: 204, statusText: 'ok' });
    await tick();
    await answer('/api/food-drives/drive/possible-actions', {
      foodDrive: [],
      centers: [{ id: 'north', actions: [] }],
    });
    await answer('/api/food-drives/drive/store-lists', [
      { centerId: 'north', name: 'Centre Nord', validatedAt: '2027-09-02T11:00:00Z' },
    ]);
    expect(page.textContent).toContain('Liste de magasins validée.');
  });
});
