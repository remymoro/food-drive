import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, computed, effect, input, linkedSignal, output, signal, viewChild } from '@angular/core';
import {
  centersSchema,
  foodDrivesSchema,
  possibleActionsSchema,
  storeListsSchema,
  type FoodDriveView,
} from '@food-drive/food-drive-contract';
import { AdminStores } from '../participation/admin-stores.js';
import { FoodDriveForm } from '../preparation/food-drive-form.js';

@Component({
  selector: 'fd-admin-food-drives',
  imports: [DatePipe, FoodDriveForm, AdminStores],
  template: `
    <section class="grid gap-6" aria-labelledby="food-drives-title">
      <div class="flex flex-wrap items-center justify-between gap-4">
        <h2 id="food-drives-title" class="text-2xl font-extrabold text-base-content">Collectes</h2>
        <div class="flex flex-wrap gap-3">
          @if (!creating() && !editing() && !correcting()) {
            <button
              class="btn fd-btn border-slate-300 bg-base-100 text-primary hover:border-primary hover:bg-base-200"
              type="button"
              (click)="refresh()"
            >
              Actualiser
            </button>
          }
          @if (canCreate() && !creating() && !editing() && !correcting()) {
            <button class="btn btn-primary fd-btn" type="button" (click)="create()">
              Créer une collecte
            </button>
          }
        </div>
      </div>

      <div role="status">
        @if (message(); as notice) {
          <p class="fd-alert-ok flex items-center gap-2 text-base">
            <span aria-hidden="true">✓</span>
            <span>{{ notice }}</span>
          </p>
        }
      </div>

      @if (creating()) {
        <fd-food-drive-form
          [allowed]="canCreate()"
          (saved)="saved()"
          (cancelled)="creating.set(false)"
        />
      }

      @if (foodDrives.isLoading() && !foodDrives.hasValue()) {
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
                  class="link min-h-[2.75rem] max-w-full min-w-0 [overflow-wrap:anywhere] text-left text-xl font-extrabold text-primary disabled:opacity-50"
                  type="button"
                  [disabled]="editing() || creating() || correcting()"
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
              @if (drive.closureRequested || selectedId() === drive.id) {
                <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
                  @if (drive.closureRequested) {
                    <span class="fd-badge fd-badge-warn">
                      <span aria-hidden="true">○</span>
                      <span>Clôture demandée</span>
                    </span>
                  }
                  @if (selectedId() === drive.id) {
                    <span class="text-sm font-bold text-primary">● Sélectionnée</span>
                  }
                </div>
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
        <section class="fd-card grid gap-6 p-5 sm:p-6" aria-labelledby="selected-title">
          <div class="flex flex-wrap items-start justify-between gap-4 border-b border-base-300 pb-4">
            <div class="grid min-w-0 gap-1">
              <div class="flex flex-wrap items-center gap-3">
                <h2 id="selected-title" class="max-w-full min-w-0 [overflow-wrap:anywhere] text-2xl font-extrabold text-base-content">
                  {{ drive.name }} — suivi des centres
                </h2>
                <span [class]="statusBadge[drive.status]">
                  <span aria-hidden="true">{{ statusSymbol[drive.status] }}</span>
                  <span>{{ statuses[drive.status] }}</span>
                </span>
              </div>
              <p class="fd-num text-base text-slate-700">
                Du {{ drive.startDay | date: 'dd/MM/yyyy' }} au {{ drive.endDay | date: 'dd/MM/yyyy' }}
              </p>
            </div>

            @if (!editing() && canEdit()) {
              <button
                class="btn btn-primary fd-btn"
                type="button"
                (click)="editing.set(true)"
              >
                Modifier la collecte
              </button>
            }
          </div>

          @if (actions.isLoading() && !actions.hasValue()) {
            <p class="text-base font-semibold text-slate-700" role="status">
              Chargement des actions possibles…
            </p>
          }
          @if (actions.error()) {
            <div class="fd-alert-error grid gap-3 sm:flex sm:items-center sm:justify-between" role="alert">
              <p>Impossible de charger les actions possibles.</p>
              <button
                class="btn fd-btn border-error bg-base-100 text-error hover:bg-red-100"
                type="button"
                (click)="actions.reload()"
              >
                Réessayer les actions
              </button>
            </div>
          }

          @if (editing()) {
            <fd-food-drive-form
              [drive]="drive"
              [allowed]="canEdit()"
              (saved)="saved()"
              (cancelled)="editing.set(false)"
              (refused)="actions.reload()"
            />
          }

          @if (centers.hasValue() || storeLists.hasValue()) {
            <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
              @if (centers.hasValue()) {
                <div class="fd-kpi">
                  <div class="text-sm font-semibold text-slate-700">Centres participants</div>
                  <div class="fd-num text-2xl font-extrabold text-base-content">
                    {{ centers.value().length }}
                  </div>
                </div>
                <div class="fd-kpi">
                  <div class="text-sm font-semibold text-slate-700">Passages saisis</div>
                  <div class="fd-num text-2xl font-extrabold text-base-content">
                    {{ totalWeighings() }}
                  </div>
                </div>
                <div class="fd-kpi">
                  <div class="text-sm font-semibold text-slate-700">Poids total</div>
                  <div class="fd-num text-2xl font-extrabold text-base-content">
                    {{ totalKilograms() }} kg
                  </div>
                </div>
              }
              @if (storeLists.hasValue()) {
                <div class="fd-kpi">
                  <div class="text-sm font-semibold text-slate-700">Listes validées</div>
                  <div class="fd-num text-2xl font-extrabold text-base-content">
                    {{ validatedLists() }} / {{ storeLists.value().length }}
                  </div>
                </div>
              }
            </div>
          }

          <div class="grid gap-6 lg:grid-cols-2">
            <div class="grid content-start gap-3">
              <h3 class="text-xl font-extrabold text-base-content">
                Validation des listes de magasins
              </h3>
              @if (storeLists.isLoading() && !storeLists.hasValue()) {
                <p class="text-base text-slate-700" role="status">Chargement des listes…</p>
              } @else if (storeLists.error()) {
                <div class="fd-alert-error grid gap-3" role="alert">
                  <p>Impossible de charger les listes de magasins.</p>
                  <button
                    class="btn fd-btn justify-self-start border-error bg-base-100 text-error hover:bg-red-100"
                    type="button"
                    (click)="storeLists.reload()"
                  >
                    Réessayer les listes
                  </button>
                </div>
              } @else if (storeLists.hasValue()) {
                <ul class="grid gap-3">
                  @for (list of storeLists.value(); track list.centerId) {
                    <li
                      class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-base-300 bg-base-100 p-4"
                    >
                      <div class="grid gap-0.5">
                        <strong class="text-base text-base-content">{{ list.name }}</strong>
                        @if (list.validatedAt) {
                          <span class="fd-num text-sm text-slate-700">
                            Validée le {{ list.validatedAt | date: 'dd/MM/yyyy HH:mm' }}
                          </span>
                        }
                      </div>
                      @if (list.validatedAt) {
                        <span class="fd-badge fd-badge-ok">
                          <span aria-hidden="true">✓</span>
                          <span>Validée</span>
                        </span>
                      } @else {
                        <span class="fd-badge fd-badge-warn">
                          <span aria-hidden="true">○</span>
                          <span>Non validée</span>
                        </span>
                      }
                    </li>
                  } @empty {
                    <li class="rounded-xl border border-base-300 p-4 text-base text-slate-700">
                      Aucun centre dans l’annuaire.
                    </li>
                  }
                </ul>
              }
            </div>

            <div class="grid content-start gap-3">
              <h3 class="text-xl font-extrabold text-base-content">
                Saisies des centres participants
              </h3>
              @if (centers.isLoading() && !centers.hasValue()) {
                <p class="text-base text-slate-700" role="status">Chargement des centres…</p>
              } @else if (centers.error()) {
                <div class="fd-alert-error grid gap-3" role="alert">
                  <p>Impossible de charger le suivi des centres.</p>
                  <button
                    class="btn fd-btn justify-self-start border-error bg-base-100 text-error hover:bg-red-100"
                    type="button"
                    (click)="centers.reload()"
                  >
                    Réessayer les centres
                  </button>
                </div>
              } @else if (centers.hasValue()) {
                <ul class="grid gap-3">
                  @for (center of centers.value(); track center.id) {
                    <li class="grid gap-2 rounded-xl border border-base-300 bg-base-100 p-4">
                      <div class="flex flex-wrap items-center justify-between gap-2">
                        <h4 class="text-base font-extrabold text-base-content">{{ center.name }}</h4>
                        <span [class]="center.completed ? 'fd-badge fd-badge-ok' : 'fd-badge fd-badge-warn'">
                          <span aria-hidden="true">{{ center.completed ? '✓' : '○' }}</span>
                          <span>Saisies : {{ center.completed ? 'Terminées' : 'Non terminées' }}</span>
                        </span>
                      </div>
                      <p class="fd-num text-base text-slate-700">
                        {{ center.weighings }} passage(s) ·
                        <strong class="text-base-content">{{ center.kilograms }} kg</strong>
                      </p>
                      <details class="rounded-lg bg-base-200 px-3 py-1">
                        <summary class="cursor-pointer py-2 text-base font-semibold text-primary">
                          Historique de {{ center.name }}
                        </summary>
                        <ul class="grid gap-1.5 pb-2 text-base text-slate-700">
                          @for (event of center.history; track $index) {
                            <li class="fd-num">
                              {{ event.at | date: 'dd/MM/yyyy HH:mm' }} — {{ events[event.type] }}
                              @if (event.reason) { : {{ event.reason }} }
                            </li>
                          } @empty {
                            <li>Aucun événement.</li>
                          }
                        </ul>
                      </details>
                    </li>
                  } @empty {
                    <li class="rounded-xl border border-base-300 p-4 text-base text-slate-700">
                      Aucun centre participant.
                    </li>
                  }
                </ul>
              }
            </div>
          </div>

          <fd-admin-stores
            [foodDriveId]="drive.id"
            [canCorrect]="canCorrect()"
            (corrected)="refresh()"
            (refused)="actions.reload()"
            (formActive)="correcting.set($event)"
          />
        </section>
      }
    </section>
  `,
})
export class AdminFoodDrives {
  /** Supplied by the host from the API session, never inferred from a food drive status. */
  readonly canCreate = input(false);
  readonly foodDriveId = input<string>();
  readonly selectionChanged = output<string | undefined>();
  readonly formActive = output<boolean>();
  protected readonly foodDrives = httpResource(() => ({ url: '/api/food-drives', timeout: 15_000 }), { parse: foodDrivesSchema.parse });
  protected readonly selectedId = linkedSignal(() => this.foodDriveId());
  // Local selection changes reset forms too; the route acknowledging the same id does not.
  protected readonly editing = linkedSignal(() => { this.selectedId(); return false; });
  protected readonly creating = linkedSignal(() => { this.selectedId(); return false; });
  protected readonly correcting = linkedSignal(() => { this.selectedId(); return false; });
  private readonly adminStores = viewChild(AdminStores);
  private readonly syncFormActive = effect(() =>
    this.formActive.emit(this.editing() || this.creating() || this.correcting()),
  );
  protected readonly message = signal('');
  protected readonly selected = computed(() => this.foodDrives.hasValue()
    ? this.foodDrives.value().find(drive => drive.id === this.selectedId()) : undefined);
  protected readonly actions = httpResource(() => this.request('possible-actions'), { parse: possibleActionsSchema.parse });
  protected readonly storeLists = httpResource(() => this.request('store-lists'), { parse: storeListsSchema.parse });
  protected readonly centers = httpResource(() => this.request('centers'), { parse: centersSchema.parse });
  protected readonly canEdit = computed(() => !this.actions.isLoading() && this.actions.hasValue()
    && this.actions.value().foodDrive.includes('edit'));
  protected readonly canCorrect = computed(() => this.actions.hasValue()
    && this.actions.value().foodDrive.includes('correct-store-answer'));
  protected readonly validatedLists = computed(() =>
    this.storeLists.hasValue() ? this.storeLists.value().filter((list) => list.validatedAt).length : 0);
  protected readonly totalWeighings = computed(() =>
    this.centers.hasValue() ? this.centers.value().reduce((sum, center) => sum + center.weighings, 0) : 0);
  protected readonly totalKilograms = computed(() =>
    this.centers.hasValue() ? this.centers.value().reduce((sum, center) => sum + center.kilograms, 0) : 0);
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
  protected readonly events = {
    completed: 'Saisies terminées',
    'completion-forced': 'Saisies terminées par l’administrateur',
    reopened: 'Centre rouvert',
  };
  private request(part: string): { url: string; timeout: number } | undefined {
    const id = this.selectedId();
    return id === undefined ? undefined : { url: `/api/food-drives/${encodeURIComponent(id)}/${part}`, timeout: 15_000 };
  }
  protected select(id: string): void {
    if (this.editing() || this.creating() || this.correcting()) return;
    this.editing.set(false);
    this.creating.set(false);
    this.message.set('');
    this.selectedId.set(id);
    this.selectionChanged.emit(id);
  }
  protected create(): void {
    if (!this.canCreate() || this.editing() || this.creating() || this.correcting()) return;
    this.selectedId.set(undefined);
    this.selectionChanged.emit(undefined);
    this.editing.set(false);
    this.creating.set(true);
    this.message.set('');
  }
  protected refresh(): void {
    this.foodDrives.reload();
    this.actions.reload();
    this.storeLists.reload();
    this.centers.reload();
    this.adminStores()?.reload();
  }
  protected saved(): void {
    this.editing.set(false);
    this.creating.set(false);
    this.message.set('Collecte enregistrée.');
    this.refresh();
  }
}
