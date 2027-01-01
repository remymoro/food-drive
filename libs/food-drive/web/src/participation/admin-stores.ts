import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import {
  afterNextRender,
  Component,
  computed,
  effect,
  inject,
  Injector,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import {
  centerNamesSchema,
  storesSchema,
  unansweredStoresSchema,
  type StoreListView,
} from '@food-drive/food-drive-contract';
import { lastKnownStores } from './last-known-stores.js';
import {
  PARTICIPATION_STATUS_BADGE,
  PARTICIPATION_STATUS_LABEL,
  PARTICIPATION_STATUS_SYMBOL,
} from './merge-stores.js';
import { StoreActionForm } from './store-action-form.js';
import { StoreIdentity } from './store-identity.js';
import { StoreSurvey } from './store-survey.js';

@Component({
  selector: 'fd-admin-stores',
  imports: [DatePipe, StoreActionForm, StoreIdentity, StoreSurvey],
  template: `
    <section class="grid gap-4" aria-labelledby="admin-stores-title">
      <h3 id="admin-stores-title" class="text-xl font-extrabold text-base-content">
        {{ lists() ? 'Recensement des magasins' : 'Magasins de la collecte' }}
      </h3>

      @if (stores.error() || unanswered.error() || centerNames.error()) {
        <div class="fd-alert-error grid gap-3 sm:flex sm:items-center sm:justify-between" role="alert">
          <p>Impossible de charger les magasins de la collecte.</p>
          <button
            class="btn fd-btn border-error bg-base-100 text-error hover:bg-red-100"
            type="button"
            (click)="reload()"
          >
            Réessayer les magasins
          </button>
        </div>
      }
      @if (mergedStores(); as rows) {
        @if (lists(); as surveyed) {
          <fd-store-survey [stores]="rows" [lists]="surveyed" />
        }
        @if (rows.length === 0) {
          <p class="rounded-xl border border-base-300 p-4 text-base text-slate-700">
            Aucun magasin dans l’annuaire.
          </p>
        } @else {
          <ul class="grid gap-3">
            @for (store of rows; track store.id) {
              <li class="grid gap-3 rounded-xl border border-base-300 bg-base-100 p-4">
                <div class="flex flex-wrap items-start justify-between gap-3">
                  <div class="grid gap-1">
                    <fd-store-identity
                      [name]="store.name"
                      [address]="store.address"
                      [centerName]="centerNameOf(store.centerId)"
                    />
                    @if (store.answeredAt) {
                      <p class="fd-num text-sm text-slate-700">
                        Répondu le {{ store.answeredAt | date: 'dd/MM/yyyy HH:mm' }}
                      </p>
                    }
                  </div>
                  <span [class]="statusClass[store.status]">
                    <span aria-hidden="true">{{ storeSymbol[store.status] }}</span>
                    <span>{{ statusLabel[store.status] }}</span>
                  </span>
                </div>

                <div role="status">
                  @if (notice()?.storeId === store.id) {
                    <p class="fd-alert-ok flex items-center gap-2 text-base">
                      <span aria-hidden="true">✓</span>
                      <span>{{ notice()?.text }}</span>
                    </p>
                  }
                </div>

                @if (canCorrect() && openedOn() !== store.id) {
                  <div>
                    <button
                      class="btn fd-btn border-slate-300 bg-base-100 text-primary hover:border-primary hover:bg-base-200"
                      type="button"
                      [id]="'correct-' + store.id"
                      [disabled]="openedOn() !== undefined"
                      (click)="open(store.id)"
                    >
                      Corriger la réponse
                    </button>
                  </div>
                }

                @if (openedOn() === store.id) {
                  <fd-store-action-form
                    [foodDriveId]="foodDriveId()"
                    [store]="store"
                    (done)="done(store.id, $event)"
                    (cancelled)="close(store.id)"
                    (refused)="refused.emit()"
                  />
                }
              </li>
            }
          </ul>
        }
      } @else if (stores.isLoading() || unanswered.isLoading()) {
        <p class="text-base text-slate-700" role="status">Chargement des magasins…</p>
      }
    </section>
  `,
})
export class AdminStores {
  readonly foodDriveId = input.required<string>();
  readonly canCorrect = input(false);
  /** Given before the start only: how far each center is with its stores. */
  readonly lists = input<readonly StoreListView[]>();
  readonly corrected = output<void>();
  readonly refused = output<void>();
  readonly formActive = output<boolean>();

  private readonly injector = inject(Injector);

  protected readonly stores = httpResource(() => this.request('stores'), {
    parse: storesSchema.parse,
  });
  protected readonly unanswered = httpResource(() => this.request('unanswered-stores'), {
    parse: unansweredStoresSchema.parse,
  });
  protected readonly centerNames = httpResource(
    () => ({ url: '/api/centers', timeout: 15_000 }),
    { parse: centerNamesSchema.parse },
  );

  protected readonly mergedStores = lastKnownStores(this.foodDriveId, this.stores, this.unanswered);

  private readonly centerById = computed(() => {
    if (!this.centerNames.hasValue()) {
      return new Map<string, string>();
    }
    return new Map(this.centerNames.value().map(({ id, name }) => [id, name]));
  });

  /** One form at a time, on one store. */
  protected readonly openedOn = linkedSignal(() => {
    this.foodDriveId();
    return undefined as string | undefined;
  });
  /** Shown in the card of the store that it is about. */
  protected readonly notice = linkedSignal(() => {
    this.foodDriveId();
    return undefined as { storeId: string; text: string } | undefined;
  });

  private readonly syncFormActive = effect(() => this.formActive.emit(this.openedOn() !== undefined));

  protected readonly statusLabel = PARTICIPATION_STATUS_LABEL;
  protected readonly statusClass = PARTICIPATION_STATUS_BADGE;
  protected readonly storeSymbol = PARTICIPATION_STATUS_SYMBOL;

  private request(part: string): { url: string; timeout: number } {
    return {
      url: `/api/food-drives/${encodeURIComponent(this.foodDriveId())}/${part}`,
      timeout: 15_000,
    };
  }

  reload(): void {
    this.stores.reload();
    this.unanswered.reload();
    this.centerNames.reload();
  }

  protected centerNameOf(centerId: string): string {
    return this.centerById().get(centerId) ?? centerId;
  }

  protected open(storeId: string): void {
    if (!this.canCorrect() || this.openedOn() !== undefined) {
      return;
    }
    this.notice.set(undefined);
    this.openedOn.set(storeId);
  }

  protected close(storeId: string): void {
    this.openedOn.set(undefined);
    this.focusOn(storeId);
  }

  protected done(storeId: string, text: string): void {
    this.close(storeId);
    this.notice.set({ storeId, text });
    this.reload();
    this.corrected.emit();
  }

  /** The form is gone: the keyboard goes on from the store it was about. */
  private focusOn(storeId: string): void {
    afterNextRender(() => document.getElementById(`correct-${storeId}`)?.focus(), {
      injector: this.injector,
    });
  }
}
