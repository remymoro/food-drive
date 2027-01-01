import { DatePipe } from '@angular/common';
import { HttpClient, httpResource } from '@angular/common/http';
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
  signal,
} from '@angular/core';
import { form, FormField, FormRoot, required } from '@angular/forms/signals';
import {
  centerNamesSchema,
  storesSchema,
  unansweredStoresSchema,
  type StoreListView,
} from '@food-drive/food-drive-contract';
import { firstValueFrom } from 'rxjs';
import { lastKnownStores } from './last-known-stores.js';
import {
  explainParticipationRefusal,
  PARTICIPATION_STATUS_BADGE,
  PARTICIPATION_STATUS_LABEL,
  PARTICIPATION_STATUS_SYMBOL,
  type ParticipatingStoreRow,
} from './merge-stores.js';
import { StoreIdentity } from './store-identity.js';
import { StoreSurvey } from './store-survey.js';

@Component({
  selector: 'fd-admin-stores',
  imports: [DatePipe, FormField, FormRoot, StoreIdentity, StoreSurvey],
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
                  @if (correctedId() === store.id) {
                    <p class="fd-alert-ok flex items-center gap-2 text-base">
                      <span aria-hidden="true">✓</span>
                      <span>Réponse corrigée.</span>
                    </p>
                  }
                </div>

                @if (canCorrect() && correctingId() !== store.id) {
                  <div>
                    <button
                      class="btn fd-btn border-slate-300 bg-base-100 text-primary hover:border-primary hover:bg-base-200"
                      type="button"
                      [id]="'correct-' + store.id"
                      [disabled]="correctingId() !== undefined || saving()"
                      (click)="startCorrection(store)"
                    >
                      Corriger la réponse
                    </button>
                  </div>
                }

                @if (correctingId() === store.id) {
                  <form
                    [formRoot]="correctionForm"
                    class="grid gap-4 rounded-xl border border-primary/40 bg-base-200 p-4"
                  >
                    <fieldset class="grid gap-2">
                      <legend class="text-base font-bold text-base-content">
                        Nouvelle réponse pour {{ store.name }}
                      </legend>
                      <div class="flex flex-wrap gap-3">
                        <button
                          class="btn fd-btn"
                          [class]="
                            participatesChoice()
                              ? 'btn-primary'
                              : 'border-slate-300 bg-base-100 text-primary'
                          "
                          type="button"
                          [attr.aria-pressed]="participatesChoice()"
                          (click)="participatesChoice.set(true)"
                        >
                          Participe
                        </button>
                        <button
                          class="btn fd-btn"
                          [class]="
                            !participatesChoice()
                              ? 'bg-neutral text-neutral-content border-neutral'
                              : 'border-slate-300 bg-base-100 text-base-content'
                          "
                          type="button"
                          [attr.aria-pressed]="!participatesChoice()"
                          (click)="participatesChoice.set(false)"
                        >
                          Ne participe pas
                        </button>
                      </div>
                    </fieldset>

                    <div class="grid gap-2">
                      <label class="text-base font-bold text-base-content" for="correction-reason">
                        Raison de la correction
                      </label>
                      <input
                        id="correction-reason"
                        class="input fd-input w-full border-2 border-slate-500 bg-base-100 px-4"
                        type="text"
                        [formField]="correctionForm.reason"
                        aria-describedby="correction-reason-problem"
                        [attr.aria-invalid]="reasonProblem() !== ''"
                      />
                      <p id="correction-reason-problem" class="text-base font-bold text-error">{{ reasonProblem() }}</p>
                    </div>

                    <div role="alert">
                      @if (refusal(); as errorText) {
                        <p class="fd-alert-error flex items-start gap-2 text-base">
                          <span aria-hidden="true">!</span>
                          <span>{{ errorText }}</span>
                        </p>
                      }
                    </div>

                    <div class="flex flex-wrap gap-3">
                      <button
                        class="btn btn-primary fd-btn"
                        type="submit"
                        [disabled]="!canCorrect() || saving()"
                      >
                        {{ saving() ? 'Correction en cours…' : 'Enregistrer la correction' }}
                      </button>
                      <button
                        class="btn fd-btn border-slate-300 bg-base-100 text-base-content hover:bg-base-200"
                        type="button"
                        [disabled]="saving()"
                        (click)="cancelCorrection()"
                      >
                        Annuler
                      </button>
                    </div>
                  </form>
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

  private readonly http = inject(HttpClient);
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

  protected readonly correctingId = linkedSignal(() => {
    this.foodDriveId();
    return undefined as string | undefined;
  });
  protected readonly participatesChoice = signal(true);
  protected readonly saving = signal(false);
  private readonly model = signal({ reason: '' });
  /** The store whose answer was just corrected: the confirmation is shown next to it. */
  protected readonly correctedId = linkedSignal(() => {
    this.foodDriveId();
    return undefined as string | undefined;
  });
  protected readonly refusal = linkedSignal(() => {
    this.foodDriveId();
    return '';
  });

  protected readonly correctionForm = form(
    this.model,
    (path) => {
      required(path.reason, { message: 'Écrivez la raison de la correction.' });
    },
    {
      submission: {
        action: () => this.saveCorrection(),
        onInvalid: () => this.correctionForm().errorSummary()[0]?.fieldTree().focusBoundControl(),
      },
    },
  );

  private readonly syncFormActive = effect(() =>
    this.formActive.emit(this.correctingId() !== undefined),
  );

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

  protected reasonProblem(): string {
    const field = this.correctionForm.reason();
    return (field.touched() && field.errors()[0]?.message) || '';
  }

  protected startCorrection(store: ParticipatingStoreRow): void {
    if (!this.canCorrect() || this.saving()) {
      return;
    }
    this.correctedId.set(undefined);
    this.refusal.set('');
    this.model.set({ reason: '' });
    this.participatesChoice.set(store.status !== 'participates');
    this.correctingId.set(store.id);
  }

  protected cancelCorrection(): void {
    const storeId = this.correctingId();
    if (this.saving() || storeId === undefined) {
      return;
    }
    this.correctingId.set(undefined);
    this.focusCorrectionOf(storeId);
    this.refusal.set('');
    this.model.set({ reason: '' });
  }

  /** The form is gone: the keyboard goes on from the store it was about. */
  private focusCorrectionOf(storeId: string): void {
    afterNextRender(() => document.getElementById(`correct-${storeId}`)?.focus(), {
      injector: this.injector,
    });
  }

  private async saveCorrection(): Promise<void> {
    const targetDriveId = this.foodDriveId();
    const storeId = this.correctingId();
    if (!this.canCorrect() || storeId === undefined || this.saving()) {
      return;
    }
    this.refusal.set('');
    this.saving.set(true);
    const { reason } = this.correctionForm().value();
    const participates = this.participatesChoice();
    try {
      const url = `/api/food-drives/${encodeURIComponent(targetDriveId)}/stores/${encodeURIComponent(storeId)}/correction`;
      await firstValueFrom(this.http.post(url, { participates, reason }, { timeout: 15_000 }));
      if (this.foodDriveId() !== targetDriveId) {
        return;
      }
      this.correctingId.set(undefined);
      this.model.set({ reason: '' });
      this.correctedId.set(storeId);
      this.focusCorrectionOf(storeId);
      this.reload();
      this.corrected.emit();
    } catch (error) {
      if (this.foodDriveId() !== targetDriveId) {
        return;
      }
      this.refusal.set(explainParticipationRefusal(error, 'La correction'));
      this.refused.emit();
    } finally {
      this.saving.set(false);
    }
  }
}
