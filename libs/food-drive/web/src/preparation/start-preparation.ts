import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, computed, input } from '@angular/core';
import {
  productsBeforeStartSchema,
  type FoodDriveView,
  type PossibleActionsView,
  type StoreListView,
} from '@food-drive/food-drive-contract';

/** What is ready before the start, and what to do next. The API decides whether it can start. */
@Component({
  selector: 'fd-start-preparation',
  imports: [DatePipe],
  template: `
    <div class="grid gap-4">
      @if (nextStep(); as step) {
        <section
          class="grid gap-1 rounded-xl border-2 border-primary bg-[#e8f1fa] p-4 sm:p-5"
          aria-labelledby="next-step-title"
        >
          <h3 id="next-step-title" class="text-base font-extrabold text-primary">Prochaine étape</h3>
          <p class="text-lg font-bold text-base-content">{{ step.what }}</p>
          @if (step.isTooEarly) {
            <p class="fd-num text-base text-slate-700">
              Démarrage possible à partir du {{ drive().startDay | date: 'dd/MM/yyyy' }}.
            </p>
          }
        </section>
      }

      <section class="grid gap-3" aria-labelledby="planning-title">
        <h3 id="planning-title" class="text-xl font-extrabold text-base-content">Planification</h3>
        <ul class="grid gap-3">
          <li class="rounded-xl border border-base-300 bg-base-100 p-4">
            <strong class="text-base text-base-content">Dates</strong>
            <p class="fd-num text-base text-slate-700">
              Du {{ drive().startDay | date: 'dd/MM/yyyy' }} au {{ drive().endDay | date: 'dd/MM/yyyy' }}
            </p>
          </li>
          <li class="grid gap-2 rounded-xl border border-base-300 bg-base-100 p-4">
            <strong class="text-base text-base-content">Produits</strong>
            @if (products.hasValue()) {
              @let list = products.value();
              @if (list.length === 0) {
                <p class="text-base text-slate-700">Aucun produit dans la liste.</p>
              } @else {
                <details class="rounded-lg bg-base-200 px-3 py-1">
                  <summary class="fd-num cursor-pointer py-2 text-base font-semibold text-primary">
                    Relire la liste : {{ list.length }} {{ list.length > 1 ? 'produits' : 'produit' }}
                  </summary>
                  <ul class="grid gap-1.5 pb-2 text-base text-slate-700">
                    @for (product of list; track product.id) {
                      <li class="flex flex-wrap gap-x-3">
                        <span class="fd-num font-semibold">{{ product.code }}</span>&ngsp;
                        <span>{{ product.name }}</span>
                      </li>
                    }
                  </ul>
                </details>
              }
            } @else if (products.error()) {
              <div class="fd-alert-error grid gap-3" role="alert">
                <p>Impossible de lire la liste des produits.</p>
                <button
                  class="btn fd-btn justify-self-start border-error bg-base-100 text-error hover:bg-red-100"
                  type="button"
                  (click)="products.reload()"
                >
                  Réessayer les produits
                </button>
              </div>
            } @else {
              <p class="text-base text-slate-700" role="status">Chargement des produits…</p>
            }
          </li>
        </ul>
      </section>
    </div>
  `,
})
export class StartPreparation {
  readonly drive = input.required<FoodDriveView>();
  /** Absent while it is unknown: no next step is made up meanwhile. */
  readonly actions = input<PossibleActionsView>();
  readonly lists = input<readonly StoreListView[]>();

  private readonly driveId = computed(() => this.drive().id);
  protected readonly products = httpResource(
    () => ({
      url: `/api/food-drives/${encodeURIComponent(this.driveId())}/products-before-start`,
      timeout: 15_000,
    }),
    { parse: productsBeforeStartSchema.parse },
  );

  protected readonly nextStep = computed(() => {
    const actions = this.actions();
    if (actions === undefined) {
      return undefined;
    }
    if (actions.foodDrive.includes('start')) {
      return { what: 'Relisez la liste des produits, puis démarrez la collecte.', isTooEarly: false };
    }
    const isTooEarly = actions.startRefusal === 'food-drive-start-too-early';
    return { what: isTooEarly ? this.surveyStep() : explain(actions.startRefusal), isTooEarly };
  });

  private surveyStep(): string {
    const lists = this.lists() ?? [];
    return lists.length > 0 && lists.every(({ validatedAt }) => validatedAt !== undefined)
      ? 'Tous les centres ont validé leur liste.'
      : 'Les centres font le tour de leurs magasins.';
  }
}

const REASONS: Record<string, string> = {
  'food-drive-without-store': 'Il faut au moins un magasin participant pour démarrer.',
  'food-drive-without-product': 'Il faut au moins un produit dans la liste pour démarrer.',
};

/** A newer API may have reasons that this screen does not know. */
function explain(startRefusal: string | undefined): string {
  return REASONS[startRefusal ?? ''] ?? 'La collecte ne peut pas encore démarrer.';
}
