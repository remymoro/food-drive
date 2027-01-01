import { DatePipe } from '@angular/common';
import { HttpClient, httpResource } from '@angular/common/http';
import { afterNextRender, Component, computed, inject, Injector, input, linkedSignal, signal } from '@angular/core';
import { form, FormField, FormRoot, required } from '@angular/forms/signals';
import { weighingsSchema, type ProductView, type WeighingView } from '@food-drive/food-drive-contract';
import { firstValueFrom } from 'rxjs';
import { explainWeighingRefusal, isRefused } from './explain-weighing-refusal.js';

/** What is already recorded for a store. A mistake is cancelled with a reason, never erased. */
@Component({
  selector: 'fd-store-weighings',
  imports: [DatePipe, FormField, FormRoot],
  template: `
    <section class="grid gap-4 border-t border-base-300 pt-6" aria-labelledby="weighings-title">
      <div class="flex flex-wrap items-baseline justify-between gap-3">
        <h3 id="weighings-title" class="text-xl font-extrabold text-base-content">
          Déjà enregistré pour ce magasin
        </h3>
        @if (weighings.hasValue()) {
          <p class="fd-num text-xl font-extrabold text-base-content">{{ total() }} kg</p>
        }
      </div>

      @if (weighings.error()) {
        <div class="fd-alert-error grid gap-3 sm:flex sm:items-center sm:justify-between" role="alert">
          <p>Impossible de charger les passages.</p>
          <button
            class="btn fd-btn border-error bg-base-100 text-error hover:bg-red-100"
            type="button"
            (click)="weighings.reload()"
          >
            Réessayer les passages
          </button>
        </div>
      } @else if (!weighings.hasValue()) {
        <p class="text-base text-slate-700" role="status">Chargement des passages…</p>
      } @else {
        <ul class="grid gap-3">
          @for (weighing of lastFirst(); track weighing.id) {
            <li
              class="grid gap-3 rounded-xl border border-base-300 p-4"
              [class]="weighing.cancellation ? 'bg-base-200' : 'bg-base-100'"
              tabindex="-1"
              [id]="'weighing-' + weighing.id"
            >
              <div class="flex flex-wrap items-baseline justify-between gap-3">
                <p class="text-lg text-base-content">
                  <strong>Passage n°&nbsp;{{ weighing.number }}</strong>
                  <span class="fd-num text-base text-slate-700">
                    · {{ weighing.recordedAt | date: 'dd/MM/yyyy HH:mm' }}
                  </span>
                </p>
                @if (weighing.cancellation) {
                  <span class="fd-badge fd-badge-neutral"><span aria-hidden="true">✕</span><span>Annulé, non compté</span></span>
                } @else {
                  <span class="fd-num text-xl font-extrabold text-base-content">{{ kilogramsOf(weighing) }} kg</span>
                }
              </div>
              <ul class="flex flex-wrap gap-x-5 gap-y-1 text-base text-slate-700">
                @for (line of weighing.lines; track $index) {
                  <li class="fd-num">{{ nameOf(line) }} {{ line.kilograms }} kg</li>
                }
              </ul>
              @if (weighing.cancellation; as cancellation) {
                <p class="text-base text-slate-700">Raison : {{ cancellation.reason }}</p>
              }

              @if (cancellingId() === weighing.id) {
                <form [formRoot]="fields" class="grid gap-4 rounded-xl border border-primary/40 bg-base-200 p-4">
                  <p class="text-base font-bold text-base-content">
                    Annuler le passage n°&nbsp;{{ weighing.number }}&nbsp;? Ses {{ kilogramsOf(weighing) }} kg ne
                    compteront plus. Il restera visible ici.
                  </p>
                  <div class="grid gap-2">
                    <label class="text-base font-bold text-base-content" for="cancel-reason">Que s’est-il passé&nbsp;?</label>
                    <input
                      id="cancel-reason"
                      class="input fd-input w-full border-2 border-slate-500 bg-base-100 px-4"
                      type="text"
                      [formField]="fields.reason"
                      aria-describedby="cancel-reason-hint cancel-reason-problem"
                      [attr.aria-invalid]="problem() !== ''"
                    />
                    <p id="cancel-reason-hint" class="text-base text-slate-700">N’écrivez aucun nom de personne.</p>
                    <p id="cancel-reason-problem" class="text-base font-bold text-error">{{ problem() }}</p>
                  </div>
                  <div role="alert">
                    @if (refusal(); as text) {
                      <p class="fd-alert-error text-base">{{ text }}</p>
                    }
                  </div>
                  <div class="flex flex-wrap gap-3">
                    <button class="btn btn-primary fd-btn" type="submit" [disabled]="isSending()">
                      {{ isSending() ? 'Annulation en cours…' : 'Oui, annuler ce passage' }}
                    </button>
                    <button
                      class="btn fd-btn border-slate-300 bg-base-100 text-base-content hover:bg-base-200"
                      type="button"
                      [disabled]="isSending()"
                      (click)="close(weighing.id)"
                    >
                      Non, le garder
                    </button>
                  </div>
                </form>
              } @else if (canCancel() && !weighing.cancellation) {
                <button
                  class="link min-h-[2.75rem] justify-self-start text-base font-semibold text-primary disabled:opacity-50"
                  type="button"
                  [disabled]="cancellingId() !== undefined"
                  [attr.aria-label]="'Je me suis trompé : annuler le passage n° ' + weighing.number"
                  (click)="open(weighing.id)"
                >
                  Je me suis trompé
                </button>
              }
            </li>
          } @empty {
            <li class="rounded-xl border border-dashed border-slate-400 p-4 text-base text-slate-700">
              Rien pour l’instant.
            </li>
          }
        </ul>
      }
    </section>
  `,
})
export class StoreWeighings {
  readonly foodDriveId = input.required<string>();
  readonly storeId = input.required<string>();
  readonly products = input<readonly ProductView[]>([]);
  readonly canCancel = input(false);

  private readonly http = inject(HttpClient);
  private readonly injector = inject(Injector);

  protected readonly weighings = httpResource(
    () => ({
      url: `/api/food-drives/${encodeURIComponent(this.foodDriveId())}/stores/${encodeURIComponent(this.storeId())}/weighings`,
      timeout: 15_000,
    }),
    { parse: weighingsSchema.parse },
  );
  protected readonly lastFirst = computed(() =>
    this.weighings.hasValue() ? [...this.weighings.value()].reverse() : [],
  );
  protected readonly total = computed(() =>
    this.lastFirst()
      .filter(({ cancellation }) => cancellation === undefined)
      .reduce((sum, weighing) => sum + this.kilogramsOf(weighing), 0),
  );
  private readonly names = computed(() => new Map(this.products().map(({ id, name }) => [id, name])));

  protected readonly cancellingId = linkedSignal(() => {
    this.storeId();
    return undefined as string | undefined;
  });
  protected readonly isSending = signal(false);
  protected readonly refusal = signal('');
  private readonly model = signal({ reason: '' });
  protected readonly fields = form(
    this.model,
    (path) => {
      required(path.reason, { message: 'Écrivez ce qui s’est passé.' });
    },
    {
      submission: {
        action: () => this.cancel(),
        onInvalid: () => this.fields().errorSummary()[0]?.fieldTree().focusBoundControl(),
      },
    },
  );

  reload(): void {
    this.weighings.reload();
  }

  protected kilogramsOf({ lines }: WeighingView): number {
    return lines.reduce((sum, { kilograms }) => sum + kilograms, 0);
  }

  /** The code of that day, when the list of products did not come. */
  protected nameOf({ productId, productCode }: WeighingView['lines'][number]): string {
    return this.names().get(productId) ?? productCode;
  }

  protected problem(): string {
    const field = this.fields.reason();
    return (field.touched() && field.errors()[0]?.message) || '';
  }

  protected open(weighingId: string): void {
    this.refusal.set('');
    this.fields().reset({ reason: '' });
    this.cancellingId.set(weighingId);
    this.focus('cancel-reason');
  }

  protected close(weighingId: string): void {
    this.cancellingId.set(undefined);
    this.focus(`weighing-${weighingId}`);
  }

  private async cancel(): Promise<void> {
    const weighingId = this.cancellingId();
    if (weighingId === undefined || this.isSending()) {
      return;
    }
    this.refusal.set('');
    this.isSending.set(true);
    try {
      const url = `/api/weighings/${encodeURIComponent(weighingId)}/cancel`;
      await firstValueFrom(this.http.post(url, { reason: this.model().reason }, { timeout: 15_000 }));
      if (this.cancellingId() === weighingId) {
        this.close(weighingId);
        this.reload();
      }
    } catch (error) {
      this.refusal.set(
        isRefused(error)
          ? explainWeighingRefusal(error)
          : 'Le serveur n’a pas répondu. Vérifiez la liste avant de réessayer.',
      );
      this.reload();
    } finally {
      this.isSending.set(false);
    }
  }

  private focus(id: string): void {
    afterNextRender(() => document.getElementById(id)?.focus(), { injector: this.injector });
  }
}
