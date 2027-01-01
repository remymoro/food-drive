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
