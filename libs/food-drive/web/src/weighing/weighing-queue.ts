import { HttpClient } from '@angular/common/http';
import { signal } from '@angular/core';
import { recordedWeighingSchema, weighingsSchema } from '@food-drive/food-drive-contract';
import { firstValueFrom } from 'rxjs';
import type { BasketHandle, QueuedWeighing } from './basket-store.js';
import { endsDoubt, explainWeighingRefusal, isRecordedOtherwise, isRefused } from './explain-weighing-refusal.js';

export interface SentWeighing {
  number: number;
  cancelled: boolean;
}

/** One sender for the chosen account and food drive. The disk is its source of truth. */
export class WeighingQueue {
  private sending: Promise<void> | undefined;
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
    if (!this.isOwner() || !this.handle.isOpen || !this.isOnline()) return Promise.resolve();
    if (this.sending) return this.sending.then(() => this.flush(freshId));
    this.sending = this.handle.withSendLock(() => this.drain(freshId))
      .catch(() => undefined)
      .finally(() => { this.sending = undefined; });
    return this.sending;
  }

  canSend(): boolean {
    return this.isOwner() && this.handle.isOpen && this.isOnline();
  }

  private async drain(freshId?: string): Promise<void> {
    while (this.canSend()) {
      const item = this.handle.queued().find((queued) => queued.refusal === undefined);
      if (!item) return;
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
        if (!recorded) return false;
        result = { number: recorded.number, cancelled: recorded.cancellation !== undefined };
      }
    } catch (error) {
      if (!this.canSend()) return false;
      if (isRefused(error) && (endsDoubt(error) || isRecordedOtherwise(error))) {
        await this.handle.refuse(id, isRecordedOtherwise(error)
          ? 'Un passage existe déjà avec un autre contenu. Vérifiez les passages enregistrés.'
          : explainWeighingRefusal(error));
        return true;
      }
      // A network failure, expired session or unrecognized reply is not proof that nothing was recorded.
      return false;
    }
    if (!this.canSend()) return false;
    // Do not remove anything before a server confirmation. A storage failure leaves it for a safe retry.
    await this.handle.acknowledge(id);
    this.sent.update((previous) => new Map(previous).set(id, result));
    this.onConfirmed();
    return true;
  }
}
