import type { Basket, BasketHandle, BasketStore } from './basket-store.js';

const DATABASE = 'food-drive-weighing';
const BASKETS = 'baskets';
/** To change with the shape of a basket: an older one is then left aside, never misread. */
const SHAPE = 1;
/** Some browsers never answer when their storage is broken: weighing must go on without it. */
const LONGEST_WAIT = 3_000;

/** Tested in a real browser, in apps/web-e2e: nothing else has these two APIs. */
export class IndexedDbBasketStore implements BasketStore {
  async open(key: string, onBusy: () => void, until: AbortSignal): Promise<BasketHandle> {
    const lease = untilPageLeaves(until);
    await takeTurn(`basket ${key}`, onBusy, lease);
    let current = await read(key);
    return {
      get basket() {
        return current;
      },
      keep: async (basket) => {
        if (lease.aborted) throw new Error('This page no longer holds the basket.');
        current = basket;
        return write(key, basket);
      },
    };
  }
}

/**
 * A browser may let the turn of a page go only seconds after it was left: it is given back at
 * once. A page that is shown again as it was no longer has its turn: it starts again.
 */
function untilPageLeaves(until: AbortSignal): AbortSignal {
  const left = new AbortController();
  addEventListener('pagehide', () => left.abort(), { signal: until });
  addEventListener('pageshow', ({ persisted }) => persisted && location.reload(), { signal: until });
  until.addEventListener('abort', () => left.abort(), { once: true });
  return left.signal;
}

/** Resolves when this tab holds the name, and lets it go at the signal. */
function takeTurn(name: string, onBusy: () => void, until: AbortSignal): Promise<void> {
  const held = new Promise<void>((resolve) => until.addEventListener('abort', () => resolve(), { once: true }));
  return new Promise((resolve, reject) => {
    const hold = (lock: Lock | null) => {
      if (lock === null) {
        onBusy();
        navigator.locks.request(name, { signal: until }, hold).catch(reject);
        return undefined;
      }
      resolve();
      return held;
    };
    navigator.locks.request(name, { ifAvailable: true }, hold).catch(reject);
  });
}

async function read(key: string): Promise<Basket | undefined> {
  const kept = await inBaskets('readonly', (baskets) => baskets.get(key));
  if (kept !== undefined && kept.shape !== SHAPE) throw new Error('This saved lot uses another shape.');
  return kept?.basket;
}

async function write(key: string, basket: Basket | undefined): Promise<void> {
  await inBaskets('readwrite', (baskets) =>
    basket === undefined ? baskets.delete(key) : baskets.put({ shape: SHAPE, basket }, key),
  );
}

/** Done once the transaction is: an accepted request alone may still be lost. */
async function inBaskets(
  mode: IDBTransactionMode,
  ask: (baskets: IDBObjectStore) => IDBRequest,
  // The shape is checked by the reader.
): Promise<{ shape: number; basket: Basket } | undefined> {
  const database = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      // A power cut may come with the network cut: the disk has to confirm.
      const transaction = database.transaction(BASKETS, mode, { durability: 'strict' });
      const request = ask(transaction.objectStore(BASKETS));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    setTimeout(() => reject(new Error('The storage of this browser does not answer.')), LONGEST_WAIT);
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(BASKETS);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
