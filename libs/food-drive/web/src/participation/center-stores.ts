import { DatePipe } from '@angular/common';
import { HttpClient, httpResource } from '@angular/common/http';
import { Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core';
import {
  foodDrivesSchema,
  possibleActionsSchema,
  storeListsSchema,
  storesSchema,
  unansweredStoresSchema,
  type FoodDriveView,
} from '@food-drive/food-drive-contract';
import { firstValueFrom } from 'rxjs';
import {
  explainParticipationRefusal,
  mergeStores,
  PARTICIPATION_STATUS_BADGE,
  PARTICIPATION_STATUS_LABEL,
  PARTICIPATION_STATUS_SYMBOL,
  type ParticipatingStoreRow,
} from './merge-stores.js';
import { StoreIdentity } from './store-identity.js';

@Component({
  selector: 'fd-center-stores',
  imports: [DatePipe, StoreIdentity],
  template: `
    <section class="grid gap-6" aria-labelledby="center-drives-title">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <h2 id="center-drives-title" class="text-2xl font-extrabold text-base-content">
          Collectes
        </h2>
        <button
          class="btn fd-btn border-slate-300 bg-base-100 text-primary hover:border-primary hover:bg-base-200"
          type="button"
          (click)="refresh()"
        >
          Actualiser
        </button>
      </div>

      <div role="status">
        @if (notice(); as text) {
          <p class="fd-alert-ok flex items-center gap-2 text-base">
            <span aria-hidden="true">✓</span>
            <span>{{ text }}</span>
          </p>
        }
      </div>

      @if (refusal(); as errorText) {
        <p class="fd-alert-error flex items-start gap-2 text-base" role="alert">
          <span aria-hidden="true">!</span>
          <span>{{ errorText }}</span>
        </p>
      }

      @if (foodDrives.isLoading()) {
        <p class="fd-card p-5 text-base font-semibold text-slate-700" role="status">
          Chargement des collectes…
        </p>
      } @else if (foodDrives.error()) {
        <div class="fd-alert-error grid gap-3 sm:flex sm:items-center sm:justify-between" role="alert">
          <p>Impossible de charger les collectes.</p>
          <button
            class="btn fd-btn border-error bg-base-100 text-error hover:bg-red-100"
            type="button"
            (click)="foodDrives.reload()"
          >
            Réessayer
          </button>
        </div>
      } @else if (foodDrives.hasValue()) {
        <ul class="grid grid-cols-1 gap-4 sm:grid-cols-[repeat(auto-fit,minmax(18rem,1fr))]">
          @for (drive of foodDrives.value(); track drive.id) {
            <li
              class="grid min-w-0 gap-3 p-5"
              [class]="selectedId() === drive.id ? 'fd-card-active' : 'fd-card'"
            >
              <div class="flex min-w-0 flex-wrap items-start justify-between gap-3">
                <button
                  class="link min-h-[2.75rem] max-w-full min-w-0 [overflow-wrap:anywhere] text-left text-xl font-extrabold text-primary"
                  type="button"
                  [attr.aria-pressed]="selectedId() === drive.id"
                  (click)="select(drive.id)"
                >
                  {{ drive.name }}
                </button>
                <span class="shrink-0" [class]="statusBadge[drive.status]">
                  <span aria-hidden="true">{{ statusSymbol[drive.status] }}</span>
                  <span>{{ statuses[drive.status] }}</span>
                </span>
              </div>
              <p class="fd-num text-base text-slate-700">
                Du {{ drive.startDay | date: 'dd/MM/yyyy' }} au {{ drive.endDay | date: 'dd/MM/yyyy' }}
              </p>
              @if (selectedId() === drive.id) {
                <span class="text-sm font-bold text-primary">● Sélectionnée</span>
              }
            </li>
          } @empty {
            <li class="fd-card p-6 text-base text-slate-700">Aucune collecte pour le moment.</li>
          }
        </ul>
      }

      @if (selectedId() !== undefined && !foodDrives.isLoading() && foodDrives.hasValue() && !selected()) {
        <p class="fd-card p-5 text-base font-semibold text-slate-700" role="status">
          Cette collecte n’existe pas.
        </p>
      }

      @if (selected(); as drive) {
        <section class="fd-card grid gap-6 p-5 sm:p-6" aria-labelledby="my-stores-title">
          <div class="flex flex-wrap items-start justify-between gap-4 border-b border-base-300 pb-4">
            <div class="grid min-w-0 gap-1">
              <h2 id="my-stores-title" class="text-2xl font-extrabold text-base-content">
                Mes magasins — {{ drive.name }}
              </h2>
              <p class="fd-num text-base text-slate-700">
                Du {{ drive.startDay | date: 'dd/MM/yyyy' }} au {{ drive.endDay | date: 'dd/MM/yyyy' }}
              </p>
            </div>

            @if (myList(); as list) {
              @if (list.validatedAt) {
                <span class="fd-badge fd-badge-ok">
                  <span aria-hidden="true">✓</span>
                  <span class="fd-num">
                    Liste validée le {{ list.validatedAt | date: 'dd/MM/yyyy HH:mm' }}
                  </span>
                </span>
              } @else {
                <span class="fd-badge fd-badge-warn">
                  <span aria-hidden="true">○</span>
                  <span>Liste non validée</span>
                </span>
              }
            }
          </div>

          @if (canValidate()) {
            <div class="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-base-200 p-4">
              <div class="grid gap-1">
                <p class="text-base font-bold text-base-content">
                  Validation de votre liste de magasins
                </p>
                @if (!storesReady()) {
                  <p class="text-base text-slate-700">
                    Chargement ou erreur sur vos magasins : vérifiez la liste avant de valider.
                  </p>
                } @else if (unansweredCount() > 0) {
                  <p class="text-base text-slate-700">
                    {{ unansweredCount() }} magasin(s) n’ont pas encore répondu : vous pouvez tout
                    de même valider votre liste.
                  </p>
                } @else {
                  <p class="text-base text-slate-700">
                    Tous vos magasins ont une réponse. Vous pouvez valider votre liste.
                  </p>
                }
              </div>
              <button
                class="btn btn-primary fd-btn"
                type="button"
                [disabled]="!storesReady() || isValidating(drive.id)"
                (click)="validateList(drive.id)"
              >
                {{
                  isValidating(drive.id)
                    ? 'Validation en cours…'
                    : 'Valider ma liste de magasins'
                }}
              </button>
            </div>
          }

          @if (storeSnapshot() === undefined && (stores.isLoading() || unanswered.isLoading())) {
            <p class="text-base font-semibold text-slate-700" role="status">
              Chargement des magasins…
            </p>
          }
          @if (stores.error() || unanswered.error()) {
            <div class="fd-alert-error grid gap-3 sm:flex sm:items-center sm:justify-between" role="alert">
              <p>Impossible de charger vos magasins.</p>
              <button
                class="btn fd-btn border-error bg-base-100 text-error hover:bg-red-100"
                type="button"
                (click)="reloadStores()"
              >
                Réessayer les magasins
              </button>
            </div>
          }
          @if (storeSnapshot() !== undefined && mergedStores().length === 0) {
            <p class="rounded-xl border border-base-300 p-5 text-base text-slate-700">
              Aucun magasin rattaché à votre centre pour cette collecte.
            </p>
          } @else if (storeSnapshot() !== undefined) {
            <ul class="grid gap-4">
              @for (store of mergedStores(); track store.id) {
                <li class="grid gap-4 rounded-xl border border-base-300 bg-base-100 p-4 sm:p-5">
                  <div class="flex flex-wrap items-start justify-between gap-3">
                    <div class="grid gap-1">
                      <fd-store-identity [name]="store.name" [address]="store.address" />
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

                  @if (canAnswer()) {
                    <div class="flex flex-wrap gap-3">
                      <button
                        class="btn fd-btn"
                        [class]="
                          store.status === 'participates'
                            ? 'btn-primary'
                            : 'border-slate-300 bg-base-100 text-primary hover:border-primary hover:bg-base-200'
                        "
                        type="button"
                        [attr.aria-pressed]="store.status === 'participates'"
                        [attr.aria-disabled]="isStoreBusy(drive.id, store.id)"
                        (click)="answer(drive.id, store.id, true)"
                      >
                        Participe
                      </button>
                      <button
                        class="btn fd-btn"
                        [class]="
                          store.status === 'declines'
                            ? 'bg-neutral text-neutral-content border-neutral'
                            : 'border-slate-300 bg-base-100 text-base-content hover:border-neutral hover:bg-base-200'
                        "
                        type="button"
                        [attr.aria-pressed]="store.status === 'declines'"
                        [attr.aria-disabled]="isStoreBusy(drive.id, store.id)"
                        (click)="answer(drive.id, store.id, false)"
                      >
                        Ne participe pas
                      </button>
                    </div>
                  }
                  @if (storeFeedback().get(store.id); as feedback) {
                    @if (feedback.kind === 'success') {
                      <p class="fd-alert-ok text-base" role="status">{{ feedback.text }}</p>
                    } @else {
                      <p class="fd-alert-error text-base" role="alert">{{ feedback.text }}</p>
                    }
                  }
                </li>
              }
            </ul>
          }
        </section>
      }
    </section>
  `,
})
export class CenterStores {
  readonly foodDriveId = input<string>();
  readonly selectionChanged = output<string | undefined>();

  private readonly http = inject(HttpClient);

  protected readonly foodDrives = httpResource(
    () => ({ url: '/api/food-drives', timeout: 15_000 }),
    { parse: foodDrivesSchema.parse },
  );
  protected readonly selectedId = linkedSignal(() => this.foodDriveId());
  protected readonly selected = computed(() =>
    this.foodDrives.hasValue()
      ? this.foodDrives.value().find((drive) => drive.id === this.selectedId())
      : undefined,
  );

  protected readonly actions = httpResource(() => this.request('possible-actions'), {
    parse: possibleActionsSchema.parse,
  });
  protected readonly stores = httpResource(() => this.request('stores'), {
    parse: storesSchema.parse,
  });
  protected readonly unanswered = httpResource(() => this.request('unanswered-stores'), {
    parse: unansweredStoresSchema.parse,
  });
  protected readonly storeLists = httpResource(() => this.request('store-lists'), {
    parse: storeListsSchema.parse,
  });

  protected readonly storesReady = computed(
    () =>
      !this.stores.isLoading() &&
      !this.stores.error() &&
      this.stores.hasValue() &&
      !this.unanswered.isLoading() &&
      !this.unanswered.error() &&
      this.unanswered.hasValue(),
  );
  // Keep the last complete pair of reads while either request is being refreshed.
  // Never reuse a snapshot for a different food drive.
  protected readonly storeSnapshot = linkedSignal<
    { id: string | undefined; rows: ParticipatingStoreRow[] | undefined },
    ParticipatingStoreRow[] | undefined
  >({
    source: () => ({
      id: this.selectedId(),
      rows: this.storesReady() && this.stores.hasValue() && this.unanswered.hasValue()
        ? mergeStores(this.stores.value(), this.unanswered.value())
        : undefined,
    }),
    computation: (source, previous) =>
      source.rows ?? (source.id === previous?.source.id ? previous?.value : undefined),
  });
  protected readonly mergedStores = computed(() => this.storeSnapshot() ?? []);
  protected readonly unansweredCount = computed(
    () => this.mergedStores().filter((store) => store.status === 'unanswered').length,
  );
  protected readonly myList = computed(() =>
    this.storeLists.hasValue() ? this.storeLists.value()[0] : undefined,
  );
  private readonly centerActions = computed(() => {
    if (!this.actions.hasValue()) {
      return [];
    }
    return this.actions.value().centers[0]?.actions ?? [];
  });
  protected readonly canAnswer = computed(() => this.centerActions().includes('answer-for-store'));
  protected readonly canValidate = computed(() =>
    this.centerActions().includes('validate-store-list'),
  );

  private readonly busyStoreKeys = signal<ReadonlySet<string>>(new Set());
  private readonly validatingDriveIds = signal<ReadonlySet<string>>(new Set());
  protected readonly notice = signal('');
  protected readonly refusal = signal('');
  protected readonly storeFeedback = linkedSignal(() => {
    this.selectedId();
    return new Map<string, { kind: 'success' | 'refusal'; text: string }>();
  });

  protected readonly statusLabel = PARTICIPATION_STATUS_LABEL;
  protected readonly statusClass = PARTICIPATION_STATUS_BADGE;
  protected readonly storeSymbol = PARTICIPATION_STATUS_SYMBOL;
  protected readonly statuses: Record<FoodDriveView['status'], string> = {
    preparation: 'En préparation',
    running: 'En cours',
    finished: 'Terminée',
    correcting: 'En correction',
  };
  protected readonly statusBadge: Record<FoodDriveView['status'], string> = {
    preparation: 'fd-badge fd-badge-neutral',
    running: 'fd-badge fd-badge-run',
    finished: 'fd-badge fd-badge-ok',
    correcting: 'fd-badge fd-badge-warn',
  };
  protected readonly statusSymbol: Record<FoodDriveView['status'], string> = {
    preparation: '•',
    running: '▶',
    finished: '✓',
    correcting: '!',
  };

  private request(part: string): { url: string; timeout: number } | undefined {
    const id = this.selectedId();
    return id === undefined
      ? undefined
      : { url: `/api/food-drives/${encodeURIComponent(id)}/${part}`, timeout: 15_000 };
  }

  protected select(id: string): void {
    this.notice.set('');
    this.refusal.set('');
    this.selectedId.set(id);
    this.selectionChanged.emit(id);
  }

  protected refresh(): void {
    this.foodDrives.reload();
    this.reloadDetails();
  }

  protected reloadStores(): void {
    this.stores.reload();
    this.unanswered.reload();
  }

  private reloadDetails(): void {
    this.actions.reload();
    this.stores.reload();
    this.unanswered.reload();
    this.storeLists.reload();
  }

  protected isStoreBusy(foodDriveId: string, storeId: string): boolean {
    return this.busyStoreKeys().has(`${foodDriveId}:${storeId}`);
  }

  protected isValidating(foodDriveId: string): boolean {
    return this.validatingDriveIds().has(foodDriveId);
  }

  protected async answer(foodDriveId: string, storeId: string, participates: boolean): Promise<void> {
    const key = `${foodDriveId}:${storeId}`;
    if (!this.canAnswer() || this.busyStoreKeys().has(key)) {
      return;
    }
    this.notice.set('');
    this.refusal.set('');
    this.storeFeedback.update((feedback) => {
      const next = new Map(feedback);
      next.delete(storeId);
      return next;
    });
    toggleKey(this.busyStoreKeys, key, true);
    try {
      const url = `/api/food-drives/${encodeURIComponent(foodDriveId)}/stores/${encodeURIComponent(storeId)}/participation`;
      await firstValueFrom(this.http.put(url, { participates }, { timeout: 15_000 }));
      if (this.selectedId() === foodDriveId) {
        this.setStoreFeedback(storeId, 'success', 'Réponse enregistrée.');
        this.reloadDetails();
      }
    } catch (error) {
      if (this.selectedId() === foodDriveId) {
        this.setStoreFeedback(storeId, 'refusal', explainParticipationRefusal(error, 'L’enregistrement de la réponse'));
        this.actions.reload();
      }
    } finally {
      toggleKey(this.busyStoreKeys, key, false);
    }
  }

  private setStoreFeedback(storeId: string, kind: 'success' | 'refusal', text: string): void {
    this.storeFeedback.update((feedback) => new Map(feedback).set(storeId, { kind, text }));
  }

  protected async validateList(foodDriveId: string): Promise<void> {
    if (!this.canValidate() || !this.storesReady() || this.isValidating(foodDriveId)) {
      return;
    }
    this.notice.set('');
    this.refusal.set('');
    toggleKey(this.validatingDriveIds, foodDriveId, true);
    try {
      const url = `/api/food-drives/${encodeURIComponent(foodDriveId)}/store-list/validate`;
      await firstValueFrom(this.http.post(url, {}, { timeout: 15_000 }));
      if (this.selectedId() === foodDriveId) {
        this.notice.set('Liste de magasins validée.');
        this.actions.reload();
        this.storeLists.reload();
      }
    } catch (error) {
      if (this.selectedId() === foodDriveId) {
        this.refusal.set(explainParticipationRefusal(error, 'La validation de la liste'));
        this.actions.reload();
        this.storeLists.reload();
      }
    } finally {
      toggleKey(this.validatingDriveIds, foodDriveId, false);
    }
  }
}

function toggleKey(
  target: { (): ReadonlySet<string>; set(next: ReadonlySet<string>): void },
  key: string,
  present: boolean,
): void {
  const next = new Set(target());
  if (present) {
    next.add(key);
  } else {
    next.delete(key);
  }
  target.set(next);
}
