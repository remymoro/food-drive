import { afterNextRender, Component, computed, inject, Injector, input, output, signal } from '@angular/core';
import type { QueuedWeighing } from './basket-store.js';
import type { Settled, WeighingQueue } from './weighing-queue.js';

/** A lot that the server refused. It stays on this computer until somebody settles it. */
@Component({
  selector: 'fd-refused-weighing',
  template: `
    <div class="grid gap-3 rounded-lg border-2 border-error bg-red-50 p-4">
      <p class="text-base font-bold text-error">Refusé : {{ item().refusal }}</p>
      <ul class="flex flex-wrap gap-x-5 gap-y-1 text-base text-base-content">
        @for (line of weighed(); track $index) {
          <li class="fd-num">{{ line }}</li>
        }
      </ul>
      @if (isAsking()) {
        <div class="grid gap-3 rounded-xl border border-primary/40 bg-base-200 p-4" role="group" [attr.aria-labelledby]="id('question')">
          <p [id]="id('question')" tabindex="-1" class="text-base font-bold text-base-content">
            @if (item().isConflict) {
              Retirer ce lot de cet ordinateur&nbsp;? Le passage déjà enregistré ne change pas. Vérifiez d’abord
              qu’il ne manque rien dans la liste du magasin.
            } @else {
              Abandonner ce lot&nbsp;? Ce qui est écrit ici ne comptera pas, et ne pourra plus être retrouvé.
            }
          </p>
          <div class="flex flex-wrap gap-3">
            <button class="btn btn-primary fd-btn" type="button" [attr.aria-disabled]="isChecking() || null" (click)="abandon()">
              {{ isChecking() ? 'Vérification en cours…' : 'Oui, abandonner ce lot' }}
            </button>
            <button
              class="btn fd-btn border-slate-300 bg-base-100 text-base-content hover:bg-base-200"
              type="button"
              [attr.aria-disabled]="isChecking() || null"
              (click)="keep()"
            >
              Non, le garder
            </button>
          </div>
        </div>
      } @else {
        @if (!item().isConflict) {
          <p class="text-base text-slate-700">Si l’administrateur a rouvert la saisie, réessayez.</p>
        }
        <div class="flex flex-wrap gap-3">
          @if (!item().isConflict) {
            <button
              class="btn fd-btn border-primary bg-base-100 text-primary"
              type="button"
              [attr.aria-label]="'Réessayer ce lot, ' + item().basket.store.name"
              (click)="retry()"
            >
              Réessayer ce lot
            </button>
          }
          <button
            class="btn fd-btn border-slate-300 bg-base-100 text-base-content hover:bg-base-200"
            type="button"
            [id]="id('abandon')"
            [attr.aria-label]="'Abandonner ce lot, ' + item().basket.store.name"
            (click)="ask()"
          >
            Abandonner ce lot
          </button>
        </div>
      }
      <div role="alert">
        @if (isStillHere()) {
          <p class="text-base font-bold text-error">
            Ce lot n’a pas pu être retiré : il reste gardé ici. Vérifiez la connexion, puis réessayez.
          </p>
        }
      </div>
    </div>
  `,
})
export class RefusedWeighing {
  readonly item = input.required<QueuedWeighing>();
  readonly queue = input.required<WeighingQueue>();
  readonly retried = output<void>();
  /** It left this computer, one way or the other. */
  readonly settled = output<Settled>();

  private readonly injector = inject(Injector);
  protected readonly isAsking = signal(false);
  protected readonly isChecking = signal(false);
  protected readonly isStillHere = signal(false);

  /** In the order of the scale. */
  protected readonly weighed = computed(() =>
    [...this.item().basket.lines].reverse().map(({ product, kilograms }) =>
      `${product.name} ${kilograms.toLocaleString('fr-FR', { maximumFractionDigits: 20 })} kg`,
    ),
  );

  protected id(part: string): string {
    return `refused-${part}-${this.item().basket.weighingId}`;
  }

  protected retry(): void {
    void this.queue().retryRefused(this.item().basket.weighingId);
    this.retried.emit();
  }

  protected ask(): void {
    this.isStillHere.set(false);
    this.isAsking.set(true);
    this.focus('question');
  }

  protected keep(): void {
    if (this.isChecking()) return;
    this.isAsking.set(false);
    this.focus('abandon');
  }

  protected async abandon(): Promise<void> {
    if (this.isChecking()) return;
    this.isChecking.set(true);
    const result = await this.queue().abandon(this.item().basket.weighingId);
    this.isChecking.set(false);
    if (result.outcome === 'kept') {
      this.isStillHere.set(true);
      return;
    }
    if (result.outcome === 'conflict') {
      // The question has just changed: it is read, and answered, again.
      this.isStillHere.set(false);
      this.focus('question');
      return;
    }
    this.settled.emit(result);
  }

  private focus(part: string): void {
    const id = this.id(part);
    afterNextRender(() => document.getElementById(id)?.focus(), { injector: this.injector });
  }
}
