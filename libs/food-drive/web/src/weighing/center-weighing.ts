import { httpResource } from '@angular/common/http';
import { Component, computed, effect, input, linkedSignal, output } from '@angular/core';
import { possibleActionsSchema, storesSchema, type FoodDriveView } from '@food-drive/food-drive-contract';
import { StoreIdentity } from '../participation/store-identity.js';
import { StorePicker } from './store-picker.js';

/** What a center weighs, one store at a time. */
@Component({
  selector: 'fd-center-weighing',
  imports: [StoreIdentity, StorePicker],
  template: `
    <section class="fd-card grid gap-6 p-5 sm:p-6" aria-labelledby="center-food-drive-title">
      <h2 id="center-food-drive-title" tabindex="-1" class="border-b border-base-300 pb-4 text-xl font-extrabold text-base-content">
        Pesée — {{ foodDrive().name }}
      </h2>

      @if (actions.error()) {
        <div class="fd-alert-error grid gap-3 sm:flex sm:items-center sm:justify-between" role="alert">
          <p>Impossible de savoir si vous pouvez peser.</p>
          <button
            class="btn fd-btn border-error bg-base-100 text-error hover:bg-red-100"
            type="button"
            (click)="actions.reload()"
          >
            Réessayer
          </button>
        </div>
      } @else if (actions.hasValue() && !canWeigh() && participating().length > 0) {
        <p class="rounded-lg border border-amber-300 bg-amber-50 p-4 text-base font-semibold text-warning">
          La saisie est fermée pour votre centre. Vous pouvez encore lire les pesées.
        </p>
      }

      @if (stores.error()) {
        <div class="fd-alert-error grid gap-3 sm:flex sm:items-center sm:justify-between" role="alert">
          <p>Impossible de charger vos magasins.</p>
          <button
            class="btn fd-btn border-error bg-base-100 text-error hover:bg-red-100"
            type="button"
            (click)="stores.reload()"
          >
            Réessayer les magasins
          </button>
        </div>
      } @else if (!stores.hasValue() || (!actions.hasValue() && !actions.error())) {
        <p class="text-base text-slate-700" role="status">Chargement de la pesée…</p>
      } @else if (participating().length === 0) {
        <p class="rounded-xl border border-base-300 p-5 text-base text-slate-700">
          Aucun de vos magasins ne participe à cette collecte.
        </p>
      } @else if (chosen(); as store) {
        <div class="flex flex-wrap items-center justify-between gap-4 rounded-xl border-2 border-primary bg-[#e8f1fa] p-4">
          <div>
            <p class="text-base text-slate-700">{{ canWeigh() ? 'Vous pesez pour' : 'Pesées de' }}</p>
            <fd-store-identity [name]="store.name" [address]="store.address" />
          </div>
          <button
            class="btn fd-btn border-slate-300 bg-base-100 text-primary hover:border-primary hover:bg-base-200"
            type="button"
            (click)="leaveStore()"
          >
            Changer de magasin
          </button>
        </div>
      } @else {
        <fd-store-picker [stores]="participating()" [canWeigh]="canWeigh()" (chosen)="chosenId.set($event)" />
      }
    </section>
  `,
})
export class CenterWeighing {
  readonly foodDrive = input.required<FoodDriveView>();
  /** A store is chosen: nothing else should take the eye. */
  readonly focused = output<boolean>();

  private readonly foodDriveId = computed(() => this.foodDrive().id);
  protected readonly actions = httpResource(() => this.request('possible-actions'), {
    parse: possibleActionsSchema.parse,
  });
  protected readonly stores = httpResource(() => this.request('stores'), { parse: storesSchema.parse });

  private readonly centerActions = computed(() =>
    this.actions.hasValue() ? (this.actions.value().centers[0]?.actions ?? []) : [],
  );
  protected readonly canWeigh = computed(() => this.centerActions().includes('weigh'));
  protected readonly participating = computed(() =>
    this.stores.hasValue() ? this.stores.value().filter(({ status }) => status === 'participates') : [],
  );
  protected readonly chosenId = linkedSignal(() => {
    this.foodDriveId();
    return undefined as string | undefined;
  });
  protected readonly chosen = computed(() =>
    this.participating().find(({ id }) => id === this.chosenId()),
  );
  private readonly syncFocused = effect(() => this.focused.emit(this.chosen() !== undefined));

  reload(): void {
    this.actions.reload();
    this.stores.reload();
  }

  protected leaveStore(): void {
    this.chosenId.set(undefined);
  }

  private request(part: string): { url: string; timeout: number } {
    return {
      url: `/api/food-drives/${encodeURIComponent(this.foodDriveId())}/${part}`,
      timeout: 15_000,
    };
  }
}
