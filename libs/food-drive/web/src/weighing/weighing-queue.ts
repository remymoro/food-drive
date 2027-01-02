import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { recordedWeighingSchema, weighingsSchema } from '@food-drive/food-drive-contract';
import { firstValueFrom } from 'rxjs';
import type { BasketHandle, QueuedWeighing } from './basket-store.js';
import { endsDoubt, explainWeighingRefusal, isRecordedOtherwise, isRefused } from './explain-weighing-refusal.js';

const FIRST_RETRY = 1_000;
const LONGEST_RETRY = 30_000;

export interface SentWeighing {
  number: number;
  cancelled: boolean;
}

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
    const url = `/api/food-drives/${encodeURIComponent(this.driveId)}/stores/${encodeURIComponent(basket.store.id)}/weighings`;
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
        const recorded = weighingsSchema.parse(await firstValueFrom(this.http.get(url, { timeout: 15_000 })))
          .find((weighing) => weighing.id === id);
        if (!recorded) return true;
        result = { number: recorded.number, cancelled: recorded.cancellation !== undefined };
      }
    } catch (error) {
      if (!this.canSend()) return false;
      // These replies can affect all passages. Do not send the rest of the queue.
      if (error instanceof HttpErrorResponse && [0, 401, 408, 409, 503].includes(error.status)) return false;
      if (isRefused(error) && (endsDoubt(error) || isRecordedOtherwise(error))) {
        await this.handle.refuse(id, isRecordedOtherwise(error)
          ? 'Un passage existe déjà avec un autre contenu. Vérifiez les passages enregistrés.'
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
