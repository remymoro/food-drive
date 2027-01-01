import { TestBed } from '@angular/core/testing';
import type { StoreListView, StoreView } from '@food-drive/food-drive-contract';
import { afterEach, describe, expect, it } from 'vitest';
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

function show(stores: ParticipatingStoreRow[], lists: StoreListView[]) {
  const fixture = TestBed.createComponent(StoreSurvey);
  fixture.componentRef.setInput('stores', stores);
  fixture.componentRef.setInput('lists', lists);
  fixture.detectChanges();
  const text = (element: Element) => element.textContent!.replace(/\s+/g, ' ').trim();
  const page: HTMLElement = fixture.nativeElement;
  return {
    counts: [...page.querySelectorAll('.fd-kpi')].map((count) => [...count.children].map(text).join(' ')),
    centers: [...page.querySelectorAll('li')].map(text),
  };
}

afterEach(() => TestBed.resetTestingModule());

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
});
