import { Component, computed, input, output } from '@angular/core';
import type { QueuedWeighing } from './basket-store.js';
import type { WeighingQueue } from './weighing-queue.js';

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
      @if (!item().isConflict) {
        <div class="grid justify-items-start gap-2">
          <p class="text-base text-slate-700">Si l’administrateur a rouvert la saisie, réessayez.</p>
          <button
            class="btn fd-btn border-primary bg-base-100 text-primary"
            type="button"
            [attr.aria-label]="'Réessayer ce lot, ' + item().basket.store.name"
            (click)="retry()"
          >
            Réessayer ce lot
          </button>
        </div>
      }
    </div>
  `,
})
export class RefusedWeighing {
  readonly item = input.required<QueuedWeighing>();
  readonly queue = input.required<WeighingQueue>();
  readonly retried = output<void>();

  /** In the order of the scale. */
  protected readonly weighed = computed(() =>
    [...this.item().basket.lines].reverse().map(({ product, kilograms }) =>
      `${product.name} ${kilograms.toLocaleString('fr-FR', { maximumFractionDigits: 20 })} kg`,
    ),
  );

  protected retry(): void {
    void this.queue().retryRefused(this.item().basket.weighingId);
    this.retried.emit();
  }
}
