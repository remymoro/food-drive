import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { recordedWeighingSchema, weighingsSchema, type WeighingView } from '@food-drive/food-drive-contract';
import { firstValueFrom } from 'rxjs';
import type { Basket, BasketHandle, QueuedWeighing } from './basket-store.js';
import { endsDoubt, explainWeighingRefusal, isRecordedOtherwise, isRefused } from './explain-weighing-refusal.js';

const FIRST_RETRY = 1_000;
const LONGEST_RETRY = 30_000;
const OTHER_CONTENT = 'Un passage existe déjà avec un autre contenu. Vérifiez les passages enregistrés.';

export interface SentWeighing {
  number: number;
  cancelled: boolean;
}

/** What became of a lot that somebody wanted to abandon. */
export type Abandonment =
  | { outcome: 'abandoned'; /** With a conflict, what the server keeps. */ other?: SentWeighing }
  /** The server had it all along: it counts, and nothing was thrown away. */
  | { outcome: 'recorded'; passage: SentWeighing }
  /** The server has something else under this identity, which nobody knew: to be asked again. */
  | { outcome: 'conflict' }
  /** The server did not say, or the disk refused: the lot is still here. */
  | { outcome: 'kept' };

/** The lot left this computer, one way or the other. */
export type Settled = Extract<Abandonment, { outcome: 'abandoned' | 'recorded' }>;

/** One sender for the chosen account and food drive. The disk is its source of truth. */
export class WeighingQueue {
  private sending: Promise<void> | undefined;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private retryDelay = FIRST_RETRY;
  private disposed = false;
  private readonly sent = signal<ReadonlyMap<string, SentWeighing>>(new Map());
  readonly confirmed = this.sent.asReadonly();

  constructor(
    private readonly http: HttpClient,
    private readonly handle: BasketHandle,
    private readonly driveId: string,
    private readonly isOwner: () => boolean,
    private readonly onConfirmed: () => void,
    private readonly isOnline = () => navigator.onLine,
  ) {}

  flush(freshId?: string): Promise<void> {
    if (!this.canSend()) return Promise.resolve();
    this.clearRetry();
    if (this.sending) return this.sending.then(() => this.flush(freshId));
    this.sending = this.handle.withSendLock(() => this.drain(freshId))
      .catch(() => undefined)
      .finally(() => {
        this.sending = undefined;
        this.scheduleRetry();
      });
    return this.sending;
  }

  /** After a reopening for instance. It is the same passage: it never counts twice. */
  async retryRefused(id: string): Promise<void> {
    try {
      await this.handle.waitAgain(id);
    } catch {
      return; // Nothing changed on the disk: the refusal is still shown.
    }
    await this.flush();
  }

  /**
   * Forgets a refused lot, only after the server said what it has. With a conflict, the server
   * has something else under the same identity: that one stays, and only this copy leaves.
   */
  async abandon(id: string): Promise<Abandonment> {
    let result = { outcome: 'kept' } as Abandonment;
    try {
      await this.handle.withSendLock(async () => {
        const item = this.handle.queued().find(({ basket }) => basket.weighingId === id);
        if (item?.refusal === undefined || !this.canSend()) return;
        const passage = await this.findRecorded(item.basket);
        if (!this.canSend()) return;
        if (passage && !passage.isSame && !item.isConflict) {
          // Its identity alone proves nothing. Nobody agreed to lose the difference yet.
          await this.handle.refuse(id, OTHER_CONTENT, true);
          result = { outcome: 'conflict' };
          return;
        }
        await this.handle.acknowledge(id);
        if (passage?.isSame) {
          this.sent.update((previous) => new Map(previous).set(id, passage));
          result = { outcome: 'recorded', passage };
        } else {
          result = { outcome: 'abandoned', ...(passage && { other: passage }) };
        }
      });
    } catch {
      // No answer, or nothing written: the lot did not move.
    }
    if (result.outcome === 'abandoned' || result.outcome === 'recorded') this.onConfirmed();
    return result;
  }

  private async findRecorded({ weighingId, store, lines }: Basket): Promise<(SentWeighing & { isSame: boolean }) | undefined> {
    const answer = await firstValueFrom(this.http.get(this.weighingsOf(store.id), { timeout: 15_000 }));
    const recorded = weighingsSchema.parse(answer).find(({ id }) => id === weighingId);
    return recorded && {
      number: recorded.number,
      cancelled: recorded.cancellation !== undefined,
      isSame: isSameContent(lines, recorded.lines),
    };
  }

  private weighingsOf(storeId: string): string {
    return `/api/food-drives/${encodeURIComponent(this.driveId)}/stores/${encodeURIComponent(storeId)}/weighings`;
  }

  dispose(): void {
    this.disposed = true;
    this.clearRetry();
  }

  private clearRetry(): void {
    clearTimeout(this.retryTimer);
    this.retryTimer = undefined;
  }

  private scheduleRetry(): void {
    if (!this.handle.queued().some(item => item.refusal === undefined)) {
      this.retryDelay = FIRST_RETRY;
      return;
    }
    if (!this.canSend()) return;
    this.retryTimer = setTimeout(() => {
      this.retryTimer = undefined;
      void this.flush();
    }, this.retryDelay);
    this.retryDelay = Math.min(this.retryDelay * 2, LONGEST_RETRY);
  }

  canSend(): boolean {
    return !this.disposed && this.isOwner() && this.handle.isOpen && this.isOnline();
  }

  private async drain(freshId?: string): Promise<void> {
    // Try each passage at most once in this round. A bad individual reply must
    // neither monopolize the queue nor cause an immediate loop.
    const attempted = new Set<string>();
    while (this.canSend()) {
      const item = this.handle.queued().find((queued) =>
        queued.refusal === undefined && !attempted.has(queued.basket.weighingId));
      if (!item) return;
      attempted.add(item.basket.weighingId);
      if (!await this.send(item, item.basket.weighingId === freshId)) return;
    }
  }

  private async send(item: QueuedWeighing, fresh: boolean): Promise<boolean> {
    const { basket } = item;
    const id = basket.weighingId;
    const url = this.weighingsOf(basket.store.id);
    const lines = [...basket.lines].reverse().map(({ product, kilograms }) => ({ productId: product.id, kilograms }));
    let result: SentWeighing;
    try {
      if (!this.canSend()) return false;
      const { number } = recordedWeighingSchema.parse(await firstValueFrom(
        this.http.put(`${url}/${encodeURIComponent(id)}`, { lines }, { timeout: 15_000 }),
      ));
      if (!this.canSend()) return false;
      if (fresh) {
        result = { number, cancelled: false };
      } else {
        // A replay can confirm an already-cancelled passage. Read its present state before saying so.
        const recorded = await this.findRecorded(basket);
        if (!recorded) return true;
        result = recorded;
      }
    } catch (error) {
      if (!this.canSend()) return false;
      // These replies can affect all passages. Do not send the rest of the queue.
      if (error instanceof HttpErrorResponse && [0, 401, 408, 409, 503].includes(error.status)) return false;
      if (isRefused(error) && (endsDoubt(error) || isRecordedOtherwise(error))) {
        await this.handle.refuse(id, isRecordedOtherwise(error)
          ? OTHER_CONTENT
          : explainWeighingRefusal(error), isRecordedOtherwise(error));
        return true;
      }
      // An unrecognized reply is not proof that nothing was recorded. Keep the
      // passage, but give the others a chance before a delayed retry.
      return true;
    }
    if (!this.canSend()) return false;
    // Do not remove anything before a server confirmation. A storage failure leaves it for a safe retry.
    await this.handle.acknowledge(id);
    this.sent.update((previous) => new Map(previous).set(id, result));
    this.onConfirmed();
    return true;
  }
}

/** As the server compares: whole kilograms, rounded up, whatever the order of the lines. */
function isSameContent(lines: Basket['lines'], recorded: WeighingView['lines']): boolean {
  const here = lines.map(({ product, kilograms }) => `${Math.ceil(kilograms)} ${product.id}`).sort();
  const there = recorded.map(({ productId, kilograms }) => `${kilograms} ${productId}`).sort();
  return here.length === there.length && here.every((line, index) => line === there[index]);
}
