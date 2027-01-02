import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { afterNextRender, afterRenderEffect, Component, computed, inject, Injector, input, linkedSignal, output, signal, viewChild } from '@angular/core';
import { foodDrivesSchema } from '@food-drive/food-drive-contract';
import { CenterStores } from '../participation/center-stores.js';
import { CenterWeighing } from '../weighing/center-weighing.js';
import {
  FOOD_DRIVE_STATUS_BADGE,
  FOOD_DRIVE_STATUS_LABEL,
  FOOD_DRIVE_STATUS_SYMBOL,
} from './food-drive-status.js';

/** The food drives of a center. The one that is chosen shows what the center does in it. */
@Component({
  selector: 'fd-center-food-drives',
  imports: [DatePipe, CenterStores, CenterWeighing],
  template: `
    <section class="grid gap-6" aria-label="Collectes de mon centre">
      @if (!isWeighing()) {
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
      }

      @if (selected(); as drive) {
        @if (drive.status === 'preparation') {
          <fd-center-stores [foodDrive]="drive" />
        } @else {
          <fd-center-weighing [foodDrive]="drive" [owner]="owner()" [currentOwner]="currentOwner()" (focused)="setWeighing($event)" />
        }
      }
    </section>
  `,
})
export class CenterFoodDrives {
  readonly foodDriveId = input<string>();
  /** The signed-in account: what stays on this computer is kept apart for each one. */
  readonly owner = input.required<string>();
  readonly currentOwner = input<() => string | undefined>(() => this.owner());
  readonly selectionChanged = output<string>();
  readonly weighingActive = output<boolean>();

  private readonly notificationRefresh = signal(0);
  private readonly focusAfterNotification = signal(false);
  protected readonly foodDrives = httpResource(
    () => {
      this.notificationRefresh();
      return { url: '/api/food-drives', timeout: 15_000 };
    },
    { parse: foodDrivesSchema.parse },
  );
  protected readonly selectedId = linkedSignal(() => this.foodDriveId());
  protected readonly selected = computed(() =>
    this.foodDrives.hasValue()
      ? this.foodDrives.value().find((drive) => drive.id === this.selectedId())
      : undefined,
  );
  private readonly injector = inject(Injector);
  private readonly survey = viewChild(CenterStores);
  private readonly weighing = viewChild(CenterWeighing);
  /** The food drives leave the screen: one thing to do at a time. */
  protected readonly isWeighing = linkedSignal(() => {
    this.selectedId();
    return false;
  });

  protected readonly statuses = FOOD_DRIVE_STATUS_LABEL;
  protected readonly statusBadge = FOOD_DRIVE_STATUS_BADGE;
  protected readonly statusSymbol = FOOD_DRIVE_STATUS_SYMBOL;

  protected setWeighing(active: boolean): void {
    this.isWeighing.set(active);
    this.weighingActive.emit(active);
  }

  protected select(id: string): void {
    this.selectedId.set(id);
    this.weighingActive.emit(false);
    this.selectionChanged.emit(id);
    // On a phone, what was asked for is below the list.
    afterNextRender(() => document.getElementById('center-food-drive-title')?.focus(), {
      injector: this.injector,
    });
  }

  /** Re-read the list even when the route stays on the same collection. */
  refreshFromNotification(): void {
    this.focusAfterNotification.set(true);
    this.notificationRefresh.update(value => value + 1);
  }

  private readonly focusRefreshedDrive = afterRenderEffect(() => {
    if (!this.focusAfterNotification() || this.foodDrives.isLoading()) return;
    this.focusAfterNotification.set(false);
    (document.getElementById('center-food-drive-title') ??
      document.getElementById('center-drives-title'))?.focus();
  });

  protected refresh(): void {
    this.foodDrives.reload();
    this.survey()?.reload();
    this.weighing()?.reload();
  }
}
