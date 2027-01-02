import { DatePipe } from '@angular/common';
import { HttpClient, httpResource } from '@angular/common/http';
import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import {
  possibleActionsSchema,
  storeListsSchema,
  storesSchema,
  unansweredStoresSchema,
  type FoodDriveView,
} from '@food-drive/food-drive-contract';
import { firstValueFrom } from 'rxjs';
import { lastKnownStores } from './last-known-stores.js';
import {
  explainParticipationRefusal,
  PARTICIPATION_STATUS_BADGE,
  PARTICIPATION_STATUS_LABEL,
  PARTICIPATION_STATUS_SYMBOL,
} from './merge-stores.js';
import { StoreIdentity } from './store-identity.js';

@Component({
  selector: 'fd-center-stores',
  imports: [DatePipe, StoreIdentity],
  template: `
    @let drive = foodDrive();
    <section class="fd-card grid gap-6 p-5 sm:p-6" aria-labelledby="center-food-drive-title">
      <div class="flex flex-wrap items-start justify-between gap-4 border-b border-base-300 pb-4">
        <div class="grid min-w-0 gap-1">
          <h2 id="center-food-drive-title" tabindex="-1" class="text-2xl font-extrabold text-base-content">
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

      @if (drive.status === 'preparation' && myList()?.validatedAt) {
        <p class="rounded-xl bg-base-200 p-4 text-base text-slate-700">
          Votre liste est fermée. Pour changer une réponse, demandez à l’administrateur.
        </p>
      }

      @if (canValidate() || missesAnswers()) {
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
                {{ unansweredCount() }} magasin(s) n’ont pas encore répondu. Indiquez pour
                chacun s’il participe ou non, puis validez votre liste.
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
            [disabled]="!canValidate() || !storesReady() || isValidating(drive.id)"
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

              @if (storeFeedback().get(store.id); as feedback) {
                @if (feedback.kind === 'success') {
                  <p class="fd-alert-ok text-base" role="status">{{ feedback.text }}</p>
                } @else {
                  <p class="fd-alert-error text-base" role="alert">{{ feedback.text }}</p>
                }
              }

              @if (canAnswer() && store.answerClosed) {
                <p class="text-base text-slate-700">
                  Réponse déjà validée. Pour la changer, demandez à l’administrateur.
                </p>
              } @else if (canAnswer()) {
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
            </li>
          }
        </ul>
      }
    </section>
  `,
})
export class CenterStores {
  readonly foodDrive = input.required<FoodDriveView>();

  private readonly http = inject(HttpClient);

  private readonly foodDriveId = computed(() => this.foodDrive().id);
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
  protected readonly storeSnapshot = lastKnownStores(this.foodDriveId, this.stores, this.unanswered);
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

  /** The list is still open, and at least one store is silent. */
  protected readonly missesAnswers = computed(
    () => this.canAnswer() && !this.myList()?.validatedAt && this.unansweredCount() > 0,
  );

  private readonly busyStoreKeys = signal<ReadonlySet<string>>(new Set());
  private readonly validatingDriveIds = signal<ReadonlySet<string>>(new Set());
  protected readonly notice = linkedSignal(() => {
    this.foodDriveId();
    return '';
  });
  protected readonly refusal = linkedSignal(() => {
    this.foodDriveId();
    return '';
  });
  protected readonly storeFeedback = linkedSignal(() => {
    this.foodDriveId();
    return new Map<string, { kind: 'success' | 'refusal'; text: string }>();
  });

  protected readonly statusLabel = PARTICIPATION_STATUS_LABEL;
  protected readonly statusClass = PARTICIPATION_STATUS_BADGE;
  protected readonly storeSymbol = PARTICIPATION_STATUS_SYMBOL;

  private request(part: string): { url: string; timeout: number } {
    return {
      url: `/api/food-drives/${encodeURIComponent(this.foodDriveId())}/${part}`,
      timeout: 15_000,
    };
  }

  protected reloadStores(): void {
    this.stores.reload();
    this.unanswered.reload();
  }

  reload(): void {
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
      if (this.foodDriveId() === foodDriveId) {
        this.setStoreFeedback(storeId, 'success', 'Réponse enregistrée.');
        this.reload();
      }
    } catch (error) {
      if (this.foodDriveId() === foodDriveId) {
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
      if (this.foodDriveId() === foodDriveId) {
        this.notice.set('Liste de magasins validée.');
        this.actions.reload();
        this.storeLists.reload();
      }
    } catch (error) {
      if (this.foodDriveId() === foodDriveId) {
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
