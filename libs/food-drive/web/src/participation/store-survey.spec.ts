import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type { PossibleActionsView, StoreListView, StoreView } from '@food-drive/food-drive-contract';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { ParticipatingStoreRow } from './merge-stores.js';
import { StoreSurvey } from './store-survey.js';

const store = (id: string, centerId: string, status: StoreView['status']): ParticipatingStoreRow => ({
  id,
  name: id,
  address: { street: '1 rue', postalCode: '00100', city: 'Town' },
  centerId,
  status,
  weighings: 0,
});

let api: HttpTestingController;

beforeEach(() => {
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
  api = TestBed.inject(HttpTestingController);
});

afterEach(() => {
  try {
    api.verify();
  } finally {
    TestBed.resetTestingModule();
  }
});

function show(
  stores: ParticipatingStoreRow[],
  lists: StoreListView[],
  centerActions: PossibleActionsView['centers'] = [],
  foodDriveId = 'drive',
) {
  const fixture = TestBed.createComponent(StoreSurvey);
  fixture.componentRef.setInput('foodDriveId', foodDriveId);
  fixture.componentRef.setInput('stores', stores);
  fixture.componentRef.setInput('lists', lists);
  fixture.componentRef.setInput('centerActions', centerActions);
  fixture.detectChanges();
  const text = (element: Element) => element.textContent!.replace(/\s+/g, ' ').trim();
  const page: HTMLElement = fixture.nativeElement;
  return {
    fixture,
    page,
    counts: [...page.querySelectorAll('.fd-kpi')].map((count) => [...count.children].map(text).join(' ')),
    centers: [...page.querySelectorAll('li')].map(text),
  };
}

const buttonOf = (row: Element, label: string) =>
  [...row.querySelectorAll('button')].find((button) => button.textContent?.trim() === label);

const tick = async (fixture: { detectChanges: () => void }) => {
  await new Promise((resolve) => setTimeout(resolve));
  fixture.detectChanges();
};

describe('the survey of the stores', () => {
  it('counts the answers, without taking a silent store for a refusal', () => {
    const { counts } = show(
      [
        store('a', 'north', 'participates'),
        store('b', 'north', 'participates'),
        store('c', 'south', 'declines'),
        store('d', 'south', 'unanswered'),
      ],
      [],
    );
    expect(counts).toEqual(['Participent 2', 'Ne participent pas 1', 'Sans réponse 1']);
  });

  it('shows every center, even the one that has not begun or has no store', () => {
    const { centers } = show(
      [
        store('a', 'north', 'participates'),
        store('b', 'north', 'declines'),
        store('c', 'south', 'unanswered'),
      ],
      [
        { centerId: 'north', name: 'North', validatedAt: '2027-01-05T10:00:00Z' },
        { centerId: 'south', name: 'South' },
        { centerId: 'east', name: 'East' },
      ],
    );
    expect(centers[0]).toContain('North 2 réponses sur 2');
    expect(centers[0]).toContain('Liste validée');
    expect(centers[1]).toContain('South 0 réponse sur 1');
    expect(centers[1]).toContain('Liste non validée');
    expect(centers[2]).toContain('East Aucun magasin');
  });

  it('shows Relancer and Valider à sa place only when the API allows them, and sends once per click', async () => {
    const { fixture, page } = show(
      [store('a', 'north', 'participates'), store('b', 'south', 'unanswered')],
      [
        { centerId: 'north', name: 'North' },
        { centerId: 'south', name: 'South' },
      ],
      [
        { id: 'north', actions: ['remind', 'validate-store-list'] },
        { id: 'south', actions: ['remind'] },
      ],
    );
    document.body.append(page);

    let changedCount = 0;
    fixture.componentInstance.changed.subscribe(() => changedCount++);

    const northRow = [...page.querySelectorAll('li')].find((li) => li.textContent?.includes('North'))!;
    const southRow = [...page.querySelectorAll('li')].find((li) => li.textContent?.includes('South'))!;

    const remindSouth = [...southRow.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Relancer')!;
    expect([...southRow.querySelectorAll('button')].some((b) => b.textContent?.includes('Valider à sa place'))).toBe(false);

    remindSouth.click();
    remindSouth.click();
    await tick(fixture);

    const remindReq = api.expectOne('/api/food-drives/drive/centers/south/reminder');
    expect(remindReq.request.method).toBe('POST');
    remindReq.flush(null, { status: 204, statusText: 'ok' });
    await tick(fixture);

    expect(southRow.textContent).toContain('Relance envoyée à South.');
    expect(document.activeElement).toBe(southRow);
    expect(changedCount).toBe(1);

    const validateNorth = [...northRow.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Valider à sa place',
    )!;
    validateNorth.click();
    await tick(fixture);
    const confirmNorth = buttonOf(northRow, 'Oui, valider la liste')!;
    confirmNorth.click();
    confirmNorth.click();
    await tick(fixture);

    const validateReq = api.expectOne('/api/food-drives/drive/centers/north/store-list/validate');
    expect(validateReq.request.method).toBe('POST');
    validateReq.flush(null, { status: 204, statusText: 'ok' });
    await tick(fixture);

    expect(northRow.textContent).toContain('Liste validée pour North.');
    expect(document.activeElement).toBe(northRow);
    expect(changedCount).toBe(2);
    page.remove();
  });

  it('explains API refusals and ignores late responses after switching food drive', async () => {
    const { fixture, page } = show(
      [store('a', 'north', 'unanswered')],
      [{ centerId: 'north', name: 'North' }],
      [{ id: 'north', actions: ['remind', 'validate-store-list'] }],
      'drive-1',
    );
    let refusedCount = 0;
    fixture.componentInstance.refused.subscribe(() => refusedCount++);

    const northRow = [...page.querySelectorAll('li')].find((li) => li.textContent?.includes('North'))!;
    const remind = [...northRow.querySelectorAll('button')].find((b) => b.textContent?.trim() === 'Relancer')!;
    remind.click();
    await tick(fixture);

    api
      .expectOne('/api/food-drives/drive-1/centers/north/reminder')
      .flush({ code: 'reminder-not-read' }, { status: 422, statusText: 'refused' });
    await tick(fixture);

    expect(northRow.textContent).toContain('Ce centre n’a pas encore lu la relance précédente.');
    expect(refusedCount).toBe(1);

    // Late response after switching to drive-2 must not show an alert or notice on drive-2.
    const validate = [...northRow.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Valider à sa place',
    )!;
    validate.click();
    await tick(fixture);
    buttonOf(northRow, 'Oui, valider la liste')!.click();
    await tick(fixture);
    const inFlight = api.expectOne('/api/food-drives/drive-1/centers/north/store-list/validate');

    fixture.componentRef.setInput('foodDriveId', 'drive-2');
    fixture.detectChanges();
    inFlight.flush({ code: 'store-list-incomplete' }, { status: 422, statusText: 'refused' });
    await tick(fixture);

    expect(northRow.querySelector('[role=alert]')).toBeNull();
    expect(refusedCount).toBe(1);
  });

  describe('before validating for a center', () => {
    const open = async () => {
      const shown = show(
        [store('a', 'north', 'participates'), store('b', 'south', 'participates')],
        [
          { centerId: 'north', name: 'North' },
          { centerId: 'south', name: 'South' },
        ],
        [
          { id: 'north', actions: ['remind', 'validate-store-list'] },
          { id: 'south', actions: ['validate-store-list'] },
        ],
      );
      document.body.append(shown.page);
      const [north, south] = shown.page.querySelectorAll('li');
      if (north === undefined || south === undefined) throw new Error('Two centers are expected.');
      buttonOf(north, 'Valider à sa place')!.click();
      await tick(shown.fixture);
      return { ...shown, north, south };
    };

    it('asks first, for this center only, and sends nothing', async () => {
      const { page, north, south } = await open();

      api.expectNone(() => true);
      expect(north.textContent).toContain('Valider la liste à la place de North ?');
      expect(document.activeElement?.id).toBe('survey-confirm-north');
      expect(buttonOf(north, 'Valider à sa place')).toBeUndefined();
      expect(buttonOf(south, 'Valider à sa place')).toBeDefined();
      page.remove();
    });

    it('sends nothing when the administrator cancels, and gives the keyboard back to the button', async () => {
      const { fixture, page, north } = await open();

      buttonOf(north, 'Annuler')!.click();
      await tick(fixture);

      api.expectNone(() => true);
      expect(buttonOf(north, 'Oui, valider la liste')).toBeUndefined();
      expect(document.activeElement).toBe(buttonOf(north, 'Valider à sa place'));
      page.remove();
    });

    it('closes the question and explains when the API refuses', async () => {
      const { fixture, page, north } = await open();

      buttonOf(north, 'Oui, valider la liste')!.click();
      await tick(fixture);
      api
        .expectOne('/api/food-drives/drive/centers/north/store-list/validate')
        .flush({ code: 'store-list-incomplete' }, { status: 422, statusText: 'refused' });
      await tick(fixture);

      expect(north.querySelector('[role=alert]')?.textContent).toContain('Un magasin n’a pas encore de réponse.');
      expect(buttonOf(north, 'Oui, valider la liste')).toBeUndefined();
      expect(document.activeElement).toBe(north);
      page.remove();
    });

    it('forgets the question after switching food drive', async () => {
      const { fixture, page, north } = await open();

      fixture.componentRef.setInput('foodDriveId', 'drive-2');
      await tick(fixture);

      expect(buttonOf(north, 'Oui, valider la liste')).toBeUndefined();
      expect(buttonOf(north, 'Valider à sa place')).toBeDefined();
      page.remove();
    });
  });
});
