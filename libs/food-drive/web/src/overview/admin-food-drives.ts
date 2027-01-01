import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, computed, effect, input, linkedSignal, output, signal } from '@angular/core';
import {
  centersSchema,
  foodDrivesSchema,
  possibleActionsSchema,
  storeListsSchema,
  type FoodDriveView,
} from '@food-drive/food-drive-contract';
import { FoodDriveForm } from '../preparation/food-drive-form.js';

@Component({
  selector: 'fd-admin-food-drives',
  imports: [DatePipe, FoodDriveForm],
  template: `
    <section class="mt-6 grid gap-6" aria-labelledby="food-drives-title">
      <div class="flex flex-wrap items-center gap-4">
        <h2 id="food-drives-title" class="text-2xl font-bold">Collectes</h2>
        @if (canCreate() && !creating() && !editing()) {
          <button class="btn btn-primary" (click)="create()">Créer une collecte</button>
        }
        @if (!creating() && !editing()) {
          <button class="btn" (click)="refresh()">Actualiser</button>
        }
      </div>
      <p role="status">{{ message() }}</p>
      @if (creating()) {
        <fd-food-drive-form [allowed]="canCreate()" (saved)="saved()" (cancelled)="creating.set(false)" />
      }
      @if (foodDrives.isLoading()) {
        <p role="status">Chargement des collectes…</p>
      } @else if (foodDrives.error()) {
        <div role="alert">
          <p>Impossible de charger les collectes.</p>
          <button class="btn" (click)="foodDrives.reload()">Réessayer</button>
        </div>
      } @else if (foodDrives.hasValue()) {
        <ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          @for (drive of foodDrives.value(); track drive.id) {
            <li class="grid gap-2 rounded-lg border border-base-content p-4">
              <button class="link py-2 text-left text-xl font-bold" [disabled]="editing() || creating()"
                [attr.aria-pressed]="selectedId() === drive.id" (click)="select(drive.id)">{{ drive.name }}</button>
              <p>Du {{ drive.startDay | date:'dd/MM/yyyy' }} au {{ drive.endDay | date:'dd/MM/yyyy' }}</p>
              <p>{{ statuses[drive.status] }}</p>
              @if (drive.closureRequested) { <p class="font-bold">Clôture demandée</p> }
            </li>
          } @empty { <li>Aucune collecte pour le moment.</li> }
        </ul>
      }
      @if (selectedId() !== undefined && !foodDrives.isLoading() && foodDrives.hasValue() && !selected()) {
        <p role="status">Cette collecte n’existe pas.</p>
      }
      @if (selected(); as drive) {
        <section class="grid gap-4" aria-labelledby="selected-title">
          <h2 id="selected-title" class="text-2xl font-bold">{{ drive.name }} — suivi des centres</h2>
          @if (actions.isLoading()) { <p role="status">Chargement des actions possibles…</p> }
          @if (actions.error()) {
            <div role="alert">
              <p>Impossible de charger les actions possibles.</p>
              <button class="btn" (click)="actions.reload()">Réessayer les actions</button>
            </div>
          }
          @if (editing()) {
            <fd-food-drive-form [drive]="drive" [allowed]="canEdit()" (saved)="saved()"
              (cancelled)="editing.set(false)" (refused)="actions.reload()" />
          } @else if (canEdit()) {
            <button class="btn btn-primary justify-self-start" (click)="editing.set(true)">Modifier la collecte</button>
          }
          <h3 class="text-xl font-bold">Validation des listes de magasins</h3>
          @if (storeLists.isLoading()) { <p role="status">Chargement des listes…</p> }
          @else if (storeLists.error()) {
            <div role="alert"><p>Impossible de charger les listes de magasins.</p>
              <button class="btn" (click)="storeLists.reload()">Réessayer les listes</button></div>
          } @else if (storeLists.hasValue()) {
            <ul class="grid gap-3">
              @for (list of storeLists.value(); track list.centerId) {
                <li class="rounded-lg border border-base-content p-4"><strong>{{ list.name }}</strong> —
                  @if (list.validatedAt) { Validée le {{ list.validatedAt | date:'dd/MM/yyyy HH:mm' }} }
                  @else { Non validée }
                </li>
              } @empty { <li>Aucun centre dans l’annuaire.</li> }
            </ul>
          }
          <h3 class="text-xl font-bold">Saisies des centres participants</h3>
          @if (centers.isLoading()) { <p role="status">Chargement des centres…</p> }
          @else if (centers.error()) {
            <div role="alert"><p>Impossible de charger le suivi des centres.</p>
              <button class="btn" (click)="centers.reload()">Réessayer les centres</button></div>
          } @else if (centers.hasValue()) {
            <ul class="grid gap-3">
              @for (center of centers.value(); track center.id) {
                <li class="grid gap-2 rounded-lg border border-base-content p-4">
                  <h4 class="font-bold">{{ center.name }}</h4>
                  <p>Saisies : {{ center.completed ? 'Terminées' : 'Non terminées' }}</p>
                  <p>{{ center.weighings }} passage(s) · {{ center.kilograms }} kg</p>
                  <details>
                    <summary class="cursor-pointer py-2">Historique de {{ center.name }}</summary>
                    <ul>
                      @for (event of center.history; track $index) {
                        <li>{{ event.at | date:'dd/MM/yyyy HH:mm' }} — {{ events[event.type] }}
                          @if (event.reason) { : {{ event.reason }} }
                        </li>
                      } @empty { <li>Aucun événement.</li> }
                    </ul>
                  </details>
                </li>
              } @empty { <li>Aucun centre participant.</li> }
            </ul>
          }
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
  private readonly syncFormActive = effect(() => this.formActive.emit(this.editing() || this.creating()));
  protected readonly message = signal('');
  protected readonly selected = computed(() => this.foodDrives.hasValue()
    ? this.foodDrives.value().find(drive => drive.id === this.selectedId()) : undefined);
  protected readonly actions = httpResource(() => this.request('possible-actions'), { parse: possibleActionsSchema.parse });
  protected readonly storeLists = httpResource(() => this.request('store-lists'), { parse: storeListsSchema.parse });
  protected readonly centers = httpResource(() => this.request('centers'), { parse: centersSchema.parse });
  protected readonly canEdit = computed(() => !this.actions.isLoading() && this.actions.hasValue()
    && this.actions.value().foodDrive.includes('edit'));
  protected readonly statuses: Record<FoodDriveView['status'], string> = {
    preparation: 'En préparation',
    running: 'En cours',
    finished: 'Terminée',
    correcting: 'En correction',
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
    this.editing.set(false);
    this.creating.set(false);
    this.message.set('');
    this.selectedId.set(id);
    this.selectionChanged.emit(id);
  }
  protected create(): void {
    if (!this.canCreate()) return;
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
  }
  protected saved(): void {
    this.editing.set(false);
    this.creating.set(false);
    this.message.set('Collecte enregistrée.');
    this.refresh();
  }
}
