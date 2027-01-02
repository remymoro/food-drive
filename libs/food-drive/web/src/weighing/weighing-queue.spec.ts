import { HttpClient, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BasketHandle, QueuedWeighing } from './basket-store.js';
import { WeighingQueue } from './weighing-queue.js';

const item = (id: string): QueuedWeighing => ({
  basket: {
    weighingId: id,
    store: { id: 'market', name: 'Marché', address: { street: '3 place', postalCode: '00100', city: 'Town' } },
    lines: [{ product: { id: 'rice', code: 'D000214', name: 'Riz', productFamilyId: 'grains' }, kilograms: 12 }],
    isInDoubt: true,
  },
});
const url = '/api/food-drives/drive/stores/market/weighings';
const recorded = (id: string) => ({
  id, number: 1, recordedAt: '2027-01-10T12:00:00Z',
  lines: [{ productId: 'rice', productCode: 'D000214', productFamilyId: 'grains', kilograms: 12 }],
});
let api: HttpTestingController;
let queue: WeighingQueue;
let owner: boolean;
const queued = signal<readonly QueuedWeighing[]>([]);
const handle: BasketHandle = {
  basket: undefined,
  isOpen: true,
  queued,
  async keep() {},
  async enqueue(basket) { queued.update(items => [...items, { basket }]); },
  async acknowledge(id) { queued.update(items => items.filter(x => x.basket.weighingId !== id)); },
  async refuse(id, refusal, isConflict) {
    queued.update(items => items.map(x => x.basket.weighingId === id ? { basket: x.basket, refusal, ...(isConflict && { isConflict }) } : x));
  },
  async waitAgain(id) { queued.update(items => items.map(x => x.basket.weighingId === id ? { basket: x.basket } : x)); },
  async withSendLock(task) { await task(); },
};
beforeEach(() => {
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
  api = TestBed.inject(HttpTestingController);
  queued.set([item('a')]);
  owner = true;
  queue = new WeighingQueue(TestBed.inject(HttpClient), handle, 'drive', () => owner, () => undefined, () => true);
  vi.useFakeTimers();
});
afterEach(() => {
  queue.dispose();
  try { api.verify(); } finally { vi.useRealTimers(); TestBed.resetTestingModule(); }
});

describe('automatic retries of validated passages', () => {
  it('retries a network failure even while the computer reports that it is online', async () => {
    const first = queue.flush('a');
    api.expectOne(url + '/a').error(new ProgressEvent('error'));
    await first;
    expect(queued()).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(999);
    api.expectNone(url + '/a');
    await vi.advanceTimersByTimeAsync(1);
    const retry = api.expectOne(url + '/a');
    expect(retry.request.body).toEqual({ lines: [{ productId: 'rice', kilograms: 12 }] });
    retry.flush({ number: 1 });
    await vi.advanceTimersByTimeAsync(0);
    api.expectOne(url).flush([recorded('a')]);
    await vi.advanceTimersByTimeAsync(0);
    expect(queued()).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('increases the delay, caps it, and clears the timer when the screen leaves', async () => {
    const sending = queue.flush();
    api.expectOne(url + '/a').error(new ProgressEvent('error'));
    await sending;
    for (const delay of [1_000, 2_000, 4_000, 8_000, 16_000, 30_000, 30_000]) {
      await vi.advanceTimersByTimeAsync(delay - 1);
      api.expectNone(url + '/a');
      await vi.advanceTimersByTimeAsync(1);
      api.expectOne(url + '/a').error(new ProgressEvent('error'));
      await vi.advanceTimersByTimeAsync(0);
    }
    queue.dispose();
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(60_000);
    api.expectNone(url + '/a');
    expect(queued()).toHaveLength(1);
  });

  it('never retries with a different account', async () => {
    const sending = queue.flush();
    api.expectOne(url + '/a').error(new ProgressEvent('error'));
    await sending;
    owner = false;
    await vi.advanceTimersByTimeAsync(60_000);
    api.expectNone(url + '/a');
    expect(vi.getTimerCount()).toBe(0);
    expect(queued()).toHaveLength(1);
  });

  it.each([400, 422, 500])('keeps a passage after an unrecognized %s and sends the next one', async status => {
    queued.set([item('a'), item('b')]);
    const sending = queue.flush();
    api.expectOne(url + '/a').flush({ code: 'unknown' }, { status, statusText: 'test' });
    await vi.advanceTimersByTimeAsync(0);
    api.expectOne(url + '/b').flush({ number: 1 });
    await vi.advanceTimersByTimeAsync(0);
    api.expectOne(url).flush([recorded('b')]);
    await sending;
    expect(queued().map(x => x.basket.weighingId)).toEqual(['a']);
    api.expectNone(url + '/a');
  });

  it.each([401, 409, 503])('stops the entire round after %s', async status => {
    queued.set([item('a'), item('b')]);
    const sending = queue.flush();
    api.expectOne(url + '/a').flush({ code: 'unknown' }, { status, statusText: 'test' });
    await sending;
    api.expectNone(url + '/b');
    expect(queued()).toHaveLength(2);
  });
});
