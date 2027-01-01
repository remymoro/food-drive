import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CenterStores } from './center-stores.js';

let api: HttpTestingController;
let fixture: ComponentFixture<CenterStores>;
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
  fixture = TestBed.createComponent(CenterStores);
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

describe('CenterStores', () => {
  it('merges stores and unanswered stores and allows validation even with unanswered stores', async () => {
    await openDrive();

    expect(page.textContent).toContain('Marché du Centre');
    expect(page.textContent).toContain('12 rue des Lilas, 47000 Agen');
    expect(page.textContent).toContain('Épicerie du Coin');
    expect(page.textContent).toContain('1 magasin(s) n’ont pas encore répondu');

    button('Valider ma liste de magasins')!.click();
    await tick();

    const request = api.expectOne('/api/food-drives/drive/store-list/validate');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({});
    request.flush(null, { status: 204, statusText: 'ok' });
    await tick();

    await answer('/api/food-drives/drive/possible-actions', {
      foodDrive: [],
      centers: [{ id: 'north', actions: ['answer-for-store'] }],
    });
    await answer('/api/food-drives/drive/store-lists', [
      { centerId: 'north', name: 'Centre Nord', validatedAt: '2027-09-02T11:00:00Z' },
    ]);

    expect(page.textContent).toContain('Liste de magasins validée.');
    expect(button('Valider ma liste de magasins')).toBeUndefined();
  });

  it('sends participation answers once per click and explains refusals', async () => {
    await openDrive();

    const declineButtons = [...page.querySelectorAll('button')].filter(
      (b) => b.textContent?.trim() === 'Ne participe pas',
    );
    declineButtons[1]!.click();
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
    expect(page.textContent).toContain('collecte n’est plus en préparation');
    expect(button('Participe')).toBeUndefined();
  });
});
