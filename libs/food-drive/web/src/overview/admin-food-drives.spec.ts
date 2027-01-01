import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AdminFoodDrives } from './admin-food-drives.js';

let api: HttpTestingController;
let fixture: ComponentFixture<AdminFoodDrives>;
let page: HTMLElement;
const drive = { id: 'drive', name: 'Autumn', startDay: '2027-10-01', endDay: '2027-10-03', status: 'preparation', closureRequested: false };
const tick = async () => { await new Promise(resolve => setTimeout(resolve)); fixture.detectChanges(); };
const button = (text: string) => [...page.querySelectorAll('button')].find(b => b.textContent?.includes(text));
const answer = async (url: string, body: object | null, status = 200) => {
  api.expectOne(url).flush(body, { status, statusText: 'test' });
  await tick();
};
async function open(actions: string[] = ['edit']) {
  await answer('/api/food-drives', [drive]);
  button('Autumn')!.click();
  await tick();
  await answer('/api/food-drives/drive/possible-actions', { foodDrive: actions, centers: [] });
  await answer('/api/food-drives/drive/store-lists', [{ centerId: 'north', name: 'North' }]);
  await answer('/api/food-drives/drive/centers', []);
  flushAdminStores();
}
function flushAdminStores(id = 'drive') {
  const base = `/api/food-drives/${encodeURIComponent(id)}`;
  for (const url of [`${base}/stores`, `${base}/unanswered-stores`, '/api/centers', `${base}/products-before-start`]) {
    for (const req of api.match(url)) {
      req.flush([], { status: 200, statusText: 'test' });
    }
  }
}
async function fill(name: string, startDay: string, endDay: string) {
  for (const [id, value] of Object.entries({ name, startDay, endDay })) {
    const input = page.querySelector<HTMLInputElement>(`#${id}`)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }
  await tick();
  button('Enregistrer')!.click();
  await tick();
}

beforeEach(async () => {
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
  api = TestBed.inject(HttpTestingController);
  fixture = TestBed.createComponent(AdminFoodDrives);
  page = fixture.nativeElement;
  document.body.append(page);
  fixture.detectChanges();
  await tick();
});
afterEach(() => { try { api.verify(); } finally { page.remove(); TestBed.resetTestingModule(); } });

describe('the administrator follows food drives', () => {
  it('explains an empty list and does not grant creation itself', async () => {
    await answer('/api/food-drives', []);
    expect(page.textContent).toContain('Aucune collecte');
    expect(button('Créer')).toBeUndefined();
  });
  it('offers retry on a failed or malformed read', async () => {
    await answer('/api/food-drives', { invalid: true });
    expect(page.textContent).toContain('Impossible de charger');
    button('Réessayer')!.click();
    await tick();
    await answer('/api/food-drives', [drive]);
    expect(button('Autumn')).toBeDefined();
  });
  it('does not infer edit rights from preparation status', async () => {
    await open([]);
    expect(button('Modifier')).toBeUndefined();
    await tick();
    expect(page.textContent).toContain('North');
    expect(page.textContent).toContain('Liste non validée');
  });
  it('speaks of the survey before the start, and of the weighings only after it', async () => {
    const second = { ...drive, id: 'drive-2', name: 'Spring', status: 'running' };
    await answer('/api/food-drives', [drive, second]);
    for (const [name, id] of [['Autumn', 'drive'], ['Spring', 'drive-2']]) {
      button(name)!.click(); await tick();
      await answer(`/api/food-drives/${id}/possible-actions`, { foodDrive: [], centers: [] });
      await answer(`/api/food-drives/${id}/store-lists`, [{ centerId: 'north', name: 'North' }]);
      await answer(`/api/food-drives/${id}/centers`, []);
      flushAdminStores(id);
      await tick();
      expect(page.textContent!.includes('Recensement des magasins')).toBe(id === 'drive');
      expect(page.textContent!.includes('Liste non validée')).toBe(id === 'drive');
      expect(page.textContent!.includes('Passages saisis')).toBe(id === 'drive-2');
      expect(page.textContent!.includes('Aucun centre n’a de dons à peser.')).toBe(id === 'drive-2');
    }
  });
  it('shows completion, totals and history returned by the API', async () => {
    await answer('/api/food-drives', [{ ...drive, status: 'correcting', closureRequested: true }]);
    button('Autumn')!.click(); await tick();
    await answer('/api/food-drives/drive/possible-actions', { foodDrive: [], centers: [] });
    await answer('/api/food-drives/drive/store-lists', [{ centerId: 'north', name: 'North', validatedAt: '2027-10-01T12:00:00Z' }]);
    await answer('/api/food-drives/drive/centers', [{ id: 'north', name: 'North', completed: true, weighings: 2, kilograms: 15, history: [{ type: 'reopened', at: '2027-10-04T10:00:00Z', reason: 'Forgotten delivery' }] }]);
    flushAdminStores();
    expect(page.textContent).toContain('Clôture demandée');
    expect(page.textContent).toContain('Terminées');
    expect(page.textContent).toContain('15 kg');
    expect(page.textContent).toContain('Forgotten delivery');
  });
  it('keeps edits after a refusal and refreshes the API actions', async () => {
    await open(); button('Modifier')!.click(); await tick();
    await fill('Updated', '2027-10-01', '2027-10-04');
    const request = api.expectOne('/api/food-drives/drive');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual({ name: 'Updated', startDay: '2027-10-01', endDay: '2027-10-04' });
    request.flush({ code: 'food-drive-not-in-preparation' }, { status: 422, statusText: 'test' });
    await tick();
    expect(page.querySelector<HTMLInputElement>('#name')!.value).toBe('Updated');
    expect(page.textContent).toContain('plus en préparation');
    await answer('/api/food-drives/drive/possible-actions', { foodDrive: [], centers: [] });
    expect(button('Enregistrer')?.disabled).toBe(true);
  });
  it('creates only once, then reloads the list', async () => {
    fixture.componentRef.setInput('canCreate', true);
    await answer('/api/food-drives', []);
    button('Créer')!.click(); await tick();
    await fill('Autumn', '2027-10-01', '2027-10-03');
    button('Enregistrement')!.click(); await tick();
    const request = api.expectOne('/api/food-drives');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ name: 'Autumn', startDay: '2027-10-01', endDay: '2027-10-03' });
    request.flush({ id: 'drive' }); await tick();
    await answer('/api/food-drives', [drive]);
    expect(page.textContent).toContain('Collecte enregistrée');
  });
  it('focuses missing fields without sending a command', async () => {
    fixture.componentRef.setInput('canCreate', true);
    await answer('/api/food-drives', []);
    button('Créer')!.click(); await tick();
    await fill('', '', '');
    expect(document.activeElement?.id).toBe('name');
    expect(page.textContent).toContain('Écrivez le nom');
  });
  it('reloads details after a successful edit', async () => {
    await open(); button('Modifier')!.click(); await tick();
    await fill('Updated', '2027-10-01', '2027-10-04');
    await answer('/api/food-drives/drive', null, 204);
    await answer('/api/food-drives', [{ ...drive, name: 'Updated', endDay: '2027-10-04' }]);
    await answer('/api/food-drives/drive/possible-actions', { foodDrive: [], centers: [] });
    await answer('/api/food-drives/drive/store-lists', []);
    await answer('/api/food-drives/drive/centers', []);
    flushAdminStores();
    expect(button('Updated')).toBeDefined();
    expect(button('Modifier')).toBeUndefined();
    expect(page.querySelector('form')).toBeNull();
  });
  it('does not expose edit while permissions fail, but still shows center progress', async () => {
    await answer('/api/food-drives', [drive]);
    button('Autumn')!.click(); await tick();
    await answer('/api/food-drives/drive/possible-actions', {}, 503);
    await answer('/api/food-drives/drive/store-lists', []);
    await answer('/api/food-drives/drive/centers', []);
    flushAdminStores();
    expect(button('Modifier')).toBeUndefined();
    expect(page.textContent).toContain('Impossible de charger les actions');
    button('Réessayer les actions')!.click(); await tick();
    await answer('/api/food-drives/drive/possible-actions', { foodDrive: ['edit'], centers: [] });
    expect(button('Modifier')).toBeDefined();
  });
  it('encodes an API identifier as one path segment', async () => {
    await answer('/api/food-drives', [{ ...drive, id: 'drive/with?#symbols' }]);
    button('Autumn')!.click(); await tick();
    const base = '/api/food-drives/drive%2Fwith%3F%23symbols';
    await answer(`${base}/possible-actions`, { foodDrive: ['edit'], centers: [] });
    await answer(`${base}/store-lists`, []);
    await answer(`${base}/centers`, []);
    flushAdminStores('drive/with?#symbols');
    button('Modifier')!.click(); await tick();
    await fill('Updated', '2027-10-01', '2027-10-04');
    await answer(base, { code: 'request-invalid' }, 400);
    await answer(`${base}/possible-actions`, { foodDrive: [], centers: [] });
  });
  it('preserves input when the server does not confirm creation', async () => {
    fixture.componentRef.setInput('canCreate', true);
    await answer('/api/food-drives', []);
    button('Créer')!.click(); await tick();
    await fill('Autumn', '2027-10-01', '2027-10-03');
    await answer('/api/food-drives', null, 504);
    expect(page.querySelector<HTMLInputElement>('#name')!.value).toBe('Autumn');
    expect(page.textContent).toContain('Vérifiez la liste avant de réessayer');
    expect(page.textContent).not.toContain('Collecte enregistrée');
  });

  it.each([
    ['food-drive-year-taken', 'Une collecte existe déjà pour cette année.'],
    ['food-drive-start-in-past', 'Le premier jour ne peut pas être dans le passé.'],
    ['unknown-refusal', 'L’enregistrement a été refusé.'],
  ])('explains a clear API refusal: %s', async (code, message) => {
    fixture.componentRef.setInput('canCreate', true);
    await answer('/api/food-drives', []);
    button('Créer')!.click(); await tick();
    await fill('Autumn', '2027-10-01', '2027-10-03');
    await answer('/api/food-drives', { code }, 422);
    expect(page.textContent).toContain(message);
    expect(page.textContent).not.toContain('pas pu être confirmé');
  });

  it.each([
    ['preparation', 'Réessayer les listes', 'store-lists'],
    ['running', 'Réessayer les centres', 'centers'],
  ])('bounds every read to fifteen seconds and offers retry after a timeout: %s', async (status, label, shown) => {
    const list = api.expectOne('/api/food-drives');
    expect(list.request.timeout).toBe(15_000);
    list.flush([{ ...drive, status }]); await tick();
    button('Autumn')!.click(); await tick();
    for (const part of ['possible-actions', 'store-lists', 'centers']) {
      const request = api.expectOne(`/api/food-drives/drive/${part}`);
      expect(request.request.timeout).toBe(15_000);
      request.error(new ProgressEvent('timeout'));
    }
    flushAdminStores();
    await tick();
    button('Réessayer les actions')!.click(); await tick();
    await answer('/api/food-drives/drive/possible-actions', { foodDrive: [], centers: [] });
    button(label)!.click(); await tick();
    await answer(`/api/food-drives/drive/${shown}`, []);
    expect(page.textContent).not.toContain('Impossible de charger');
  });

  it('computes synthetic indicators across multiple centers', async () => {
    await answer('/api/food-drives', [{ ...drive, status: 'running' }]);
    button('Autumn')!.click();
    await tick();
    await answer('/api/food-drives/drive/possible-actions', { foodDrive: [], centers: [] });
    await answer('/api/food-drives/drive/store-lists', [
      { centerId: 'north', name: 'North', validatedAt: '2027-10-01T12:00:00Z' },
      { centerId: 'south', name: 'South' },
      { centerId: 'east', name: 'East', validatedAt: '2027-10-01T13:00:00Z' },
    ]);
    await answer('/api/food-drives/drive/centers', [
      { id: 'north', name: 'North', completed: true, weighings: 2, kilograms: 15, history: [] },
      { id: 'south', name: 'South', completed: false, weighings: 5, kilograms: 42, history: [] },
    ]);
    flushAdminStores();

    const kpis = [...page.querySelectorAll('.fd-kpi')].map((el) => el.textContent?.replace(/\s+/g, ' ').trim());
    expect(kpis).toEqual([
      'Centres avec des dons à peser 2',
      'Passages saisis 7',
      'Poids total 57 kg',
    ]);
  });

  it('prevents switching food drives or starting creation while a store correction form is open', async () => {
    fixture.componentRef.setInput('canCreate', true);
    const second = { ...drive, id: 'drive-2', name: 'Spring' };
    await answer('/api/food-drives', [drive, second]);
    button('Autumn')!.click();
    await tick();
    await answer('/api/food-drives/drive/possible-actions', {
      foodDrive: ['correct-store-answer'],
      centers: [],
    });
    await answer('/api/food-drives/drive/store-lists', [{ centerId: 'north', name: 'North' }]);
    await answer('/api/food-drives/drive/centers', []);
    for (const req of api.match('/api/food-drives/drive/stores')) {
      req.flush([
        {
          id: 'store-1',
          name: 'Marché',
          address: { street: '1 rue', postalCode: '47000', city: 'Agen' },
          centerId: 'north',
          status: 'participates',
          weighings: 0,
          kilograms: 0,
        },
      ]);
    }
    for (const req of api.match('/api/food-drives/drive/unanswered-stores')) {
      req.flush([]);
    }
    await answer('/api/food-drives/drive/products-before-start', []);
    for (const req of api.match('/api/centers')) {
      req.flush([{ id: 'north', name: 'North' }]);
    }
    await tick();

    button('Corriger la réponse')!.click();
    await tick();

    expect(button('Spring')?.disabled).toBe(true);
    expect(button('Créer une collecte')).toBeUndefined();
    button('Annuler')!.click();
    await tick();
    expect(button('Spring')?.disabled).toBe(false);
    expect(button('Créer une collecte')).toBeDefined();

    // The router acknowledges the selected food drive, then Back removes it.
    fixture.componentRef.setInput('foodDriveId', 'drive');
    await tick();
    button('Corriger la réponse')!.click();
    await tick();
    expect(button('Créer une collecte')).toBeUndefined();

    fixture.componentRef.setInput('foodDriveId', undefined);
    await tick();
    expect(button('Créer une collecte')).toBeDefined();
    expect(button('Actualiser')).toBeDefined();
    expect(button('Spring')?.disabled).toBe(false);
  });


  it('closes the other actions during the confirmation, then says that the food drive started', async () => {
    fixture.componentRef.setInput('canCreate', true);
    const store = { id: 'store-1', name: 'Market', address: { street: '1 rue', postalCode: '00100', city: 'Town' }, centerId: 'north' };
    const rice = { id: 'rice', code: 'D000214', name: 'Riz long', productFamilyId: 'grains' };
    const second = { ...drive, id: 'drive-2', name: 'Spring' };
    await answer('/api/food-drives', [drive, second]);
    button('Autumn')!.click(); await tick();
    await answer('/api/food-drives/drive/possible-actions', { foodDrive: ['edit', 'correct-store-answer', 'start'], centers: [] });
    await answer('/api/food-drives/drive/products-before-start', [rice]);
    await answer('/api/food-drives/drive/stores', [{ ...store, status: 'participates', weighings: 0, kilograms: 0 }]);
    flushAdminStores();
    await answer('/api/food-drives/drive/store-lists', []);
    await answer('/api/food-drives/drive/centers', []);
    expect(button('Corriger la réponse')).toBeDefined();

    button('Démarrer la collecte')!.click(); await tick();
    await answer('/api/food-drives/drive/products-before-start', [rice]);
    for (const name of ['Créer une collecte', 'Actualiser', 'Modifier la collecte', 'Corriger la réponse']) {
      expect(button(name), name).toBeUndefined();
    }
    expect(button('Spring')!.disabled).toBe(true);

    button('Oui, démarrer')!.click(); await tick();
    await answer('/api/food-drives/drive/start', null, 204);
    await answer('/api/food-drives', [{ ...drive, status: 'running' }, second]);
    await answer('/api/food-drives/drive/possible-actions', { foodDrive: [], centers: [] });
    await answer('/api/food-drives/drive/store-lists', []);
    await answer('/api/food-drives/drive/centers', [{ id: 'north', name: 'North', completed: false, weighings: 0, kilograms: 0, history: [] }]);
    flushAdminStores();
    await tick();

    expect(page.textContent).toContain('La collecte a démarré. Les centres peuvent peser.');
    expect(document.activeElement?.id).toBe('selected-title');
    expect(page.textContent).not.toContain('Prochaine étape');
    expect(button('Spring')!.disabled).toBe(false);
  });
});
