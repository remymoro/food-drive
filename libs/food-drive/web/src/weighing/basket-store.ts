import { InjectionToken, type Signal } from '@angular/core';
import type { ProductView, StoreView } from '@food-drive/food-drive-contract';
import { IndexedDbBasketStore } from './indexed-db-basket-store.js';

export interface BasketLine {
  product: ProductView;
  kilograms: number;
}

/** What a center has weighed for one store and not recorded yet. It names nobody. */
export interface Basket {
  /** Chosen once, for the first line: the server keeps only one weighing for it. */
  weighingId: string;
  /** To show it again even when the stores cannot be read. */
  store: Pick<StoreView, 'id' | 'name' | 'address'>;
  /** The last one first. */
  lines: readonly BasketLine[];
  /** It was sent, and the answer is not known: it must not change any more. */
  isInDoubt: boolean;
}

export interface QueuedWeighing {
  readonly basket: Basket;
  /** A definitive refusal is kept for the responsible person, never automatically lost. */
  readonly refusal?: string;
  /** The server has this lot with another content: sending it again cannot help. */
  readonly isConflict?: true;
}

/** The basket and queue of one account in one food drive, held by one tab at a time. */
export interface BasketHandle {
  /** What was left there, then the last one given: never one that was recorded meanwhile. */
  readonly basket: Basket | undefined;
  /** Resolves once the basket is really kept, and rejects if it is not. Without one, forgets it. */
  keep(basket: Basket | undefined): Promise<void>;
  readonly queued: Signal<readonly QueuedWeighing[]>;
  readonly isOpen: boolean;
  /** One durable operation: remove the draft and add the immutable passage. */
  enqueue(basket: Basket): Promise<void>;
  acknowledge(id: string): Promise<void>;
  refuse(id: string, reason: string, isConflict: boolean): Promise<void>;
  /** The refusal no longer holds: the same passage waits for the server again. */
  waitAgain(id: string): Promise<void>;
  /** A separate lock covers an outstanding network request even during a tab handover. */
  withSendLock(task: () => Promise<void>): Promise<void>;
}

/** Port: keeps the baskets on this computer, whatever happens to the page. */
export interface BasketStore {
  /**
   * Waits for its turn: two tabs on the same basket would erase the lines of each other.
   * @param key never shared by two accounts, nor by two food drives
   * @param onBusy called when another tab holds it
   * @param until gives the basket back to the other tabs
   */
  open(key: string, onBusy: () => void, until: AbortSignal): Promise<BasketHandle>;
}

export const BASKET_STORE = new InjectionToken<BasketStore>('BasketStore', {
  providedIn: 'root',
  factory: () => new IndexedDbBasketStore(),
});
