import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import {
  afterNextRender,
  Component,
  computed,
  inject,
  Injector,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import type { PossibleActionsView, StoreListView } from '@food-drive/food-drive-contract';
import { firstValueFrom } from 'rxjs';
import { explainParticipationRefusal, type ParticipatingStoreRow } from './merge-stores.js';

type CenterSurveyAction = 'remind' | 'validate-store-list';

/** Before the start: how far the centers are with their stores. Every center is in. */
@Component({
  selector: 'fd-store-survey',
  imports: [DatePipe],
  template: `
    <div class="grid gap-4">
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
        @for (count of counts(); track count.label) {
          <div class="fd-kpi">
            <div class="text-sm font-semibold text-slate-700">{{ count.label }}</div>
            <div class="fd-num text-2xl font-extrabold text-base-content">{{ count.value }}</div>
          </div>
        }
      </div>
      <ul class="grid gap-3 lg:grid-cols-2">
        @for (center of centers(); track center.id) {
          <li
            [id]="'survey-center-' + center.id"
            tabindex="-1"
            class="grid gap-3 rounded-xl border border-base-300 bg-base-100 p-4"
          >
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div class="grid gap-0.5">
                <strong class="text-base text-base-content">{{ center.name }}</strong>
                <span class="fd-num text-base text-slate-700">
                  @if (center.stores === 0) {
                    Aucun magasin
                  } @else {
                    {{ center.answers }} {{ center.answers > 1 ? 'réponses' : 'réponse' }} sur
                    {{ center.stores }}
                  }
                </span>
                @if (center.validatedAt) {
                  <span class="fd-num text-sm text-slate-700">
                    Validée le {{ center.validatedAt | date: 'dd/MM/yyyy HH:mm' }}
                  </span>
                }
              </div>
              <span [class]="center.validatedAt ? 'fd-badge fd-badge-ok' : 'fd-badge fd-badge-warn'">
                <span aria-hidden="true">{{ center.validatedAt ? '✓' : '○' }}</span>
                <span>{{ center.validatedAt ? 'Liste validée' : 'Liste non validée' }}</span>
              </span>
            </div>

            @if (notice()?.centerId === center.id) {
              <p class="fd-alert-ok flex items-center gap-2 text-base" role="status">
                <span aria-hidden="true">✓</span>
                <span>{{ notice()?.text }}</span>
              </p>
            }

            @if (error()?.centerId === center.id) {
              <p class="fd-alert-error flex items-start gap-2 text-base" role="alert">
                <span aria-hidden="true">!</span>
                <span>{{ error()?.text }}</span>
              </p>
            }

            @if (isConfirming(center.id)) {
              <div
                class="grid gap-3 rounded-lg bg-base-200 p-3"
                role="group"
                [attr.aria-labelledby]="'survey-confirm-' + center.id"
              >
                <p
                  [id]="'survey-confirm-' + center.id"
                  class="text-base font-semibold text-base-content"
                  tabindex="-1"
                >
                  Valider la liste à la place de {{ center.name }} ? Ce centre ne pourra plus changer ses
                  réponses.
                </p>
                <div class="flex flex-wrap gap-3">
                  <button
                    class="btn btn-primary fd-btn aria-disabled:opacity-60"
                    type="button"
                    [attr.aria-disabled]="isSending(center.id, 'validate-store-list') || null"
                    (click)="validateFor(center.id, center.name)"
                  >
                    {{
                      isSending(center.id, 'validate-store-list')
                        ? 'Validation en cours…'
                        : 'Oui, valider la liste'
                    }}
                  </button>
                  @if (!isSending(center.id, 'validate-store-list')) {
                    <button
                      class="btn fd-btn border-slate-300 bg-base-100 text-primary hover:border-primary hover:bg-base-200"
                      type="button"
                      (click)="cancelValidation(center.id)"
                    >
                      Annuler
                    </button>
                  }
                </div>
              </div>
            } @else if (canRemind(center.id) || canValidate(center.id)) {
              <div class="flex flex-wrap gap-3">
                @if (canRemind(center.id)) {
                  <button
                    class="btn fd-btn border-slate-300 bg-base-100 text-primary hover:border-primary hover:bg-base-200 aria-disabled:opacity-60"
                    type="button"
                    [attr.aria-disabled]="isSending(center.id, 'remind') || null"
                    (click)="remind(center.id, center.name)"
                  >
                    {{ isSending(center.id, 'remind') ? 'Relance en cours…' : 'Relancer' }}
                  </button>
                }
                @if (canValidate(center.id)) {
                  <button
                    [id]="'survey-validate-' + center.id"
                    class="btn btn-primary fd-btn"
                    type="button"
                    (click)="askValidation(center.id)"
                  >
                    Valider à sa place
                  </button>
                }
              </div>
            }
          </li>
        } @empty {
          <li class="rounded-xl border border-base-300 p-4 text-base text-slate-700">
            Aucun centre dans l’annuaire.
          </li>
        }
      </ul>
    </div>
  `,
})
export class StoreSurvey {
  readonly foodDriveId = input<string>();
  readonly stores = input.required<readonly ParticipatingStoreRow[]>();
  readonly lists = input.required<readonly StoreListView[]>();
  readonly centerActions = input<PossibleActionsView['centers']>([]);
  readonly changed = output<void>();
  readonly refused = output<void>();

  private readonly http = inject(HttpClient);
  private readonly injector = inject(Injector);

  private readonly pending = linkedSignal(() => {
    this.foodDriveId();
    return [] as readonly { centerId: string; action: CenterSurveyAction }[];
  });
  /** The center whose list is about to be validated: nothing is sent before a second click. */
  private readonly confirming = linkedSignal(() => {
    this.foodDriveId();
    return undefined as string | undefined;
  });
  protected readonly notice = linkedSignal(() => {
    this.foodDriveId();
    return undefined as { centerId: string; text: string } | undefined;
  });
  protected readonly error = linkedSignal(() => {
    this.foodDriveId();
    return undefined as { centerId: string; text: string } | undefined;
  });

  protected readonly counts = computed(() => {
    const count = (status: ParticipatingStoreRow['status']) =>
      this.stores().filter((store) => store.status === status).length;
    return [
      { label: 'Participent', value: count('participates') },
      { label: 'Ne participent pas', value: count('declines') },
      { label: 'Sans réponse', value: count('unanswered') },
    ];
  });

  protected readonly centers = computed(() =>
    this.lists().map(({ centerId, name, validatedAt }) => {
      const stores = this.stores().filter((store) => store.centerId === centerId);
      const answers = stores.filter((store) => store.status !== 'unanswered').length;
      return { id: centerId, name, validatedAt, stores: stores.length, answers };
    }),
  );

  private actionsOf(centerId: string): readonly string[] {
    return this.centerActions().find(({ id }) => id === centerId)?.actions ?? [];
  }

  protected canRemind(centerId: string): boolean {
    return this.foodDriveId() !== undefined && this.actionsOf(centerId).includes('remind');
  }

  protected canValidate(centerId: string): boolean {
    return (
      this.foodDriveId() !== undefined &&
      this.actionsOf(centerId).includes('validate-store-list')
    );
  }

  /** The question goes away by itself when the API no longer allows the validation. */
  protected isConfirming(centerId: string): boolean {
    return this.confirming() === centerId && this.canValidate(centerId);
  }

  protected askValidation(centerId: string): void {
    this.notice.set(undefined);
    this.error.set(undefined);
    this.confirming.set(centerId);
    this.focus(`survey-confirm-${centerId}`);
  }

  protected cancelValidation(centerId: string): void {
    this.confirming.set(undefined);
    this.focus(`survey-validate-${centerId}`);
  }

  private focus(id: string): void {
    afterNextRender(() => document.getElementById(id)?.focus(), { injector: this.injector });
  }

  protected isSending(centerId: string, action: CenterSurveyAction): boolean {
    return this.pending().some((entry) => entry.centerId === centerId && entry.action === action);
  }

  protected remind(centerId: string, centerName: string): Promise<void> {
    return this.send(
      centerId,
      'remind',
      'reminder',
      `Relance envoyée à ${centerName}.`,
      'La relance',
    );
  }

  protected validateFor(centerId: string, centerName: string): Promise<void> {
    return this.send(
      centerId,
      'validate-store-list',
      'store-list/validate',
      `Liste validée pour ${centerName}.`,
      'La validation de la liste',
    );
  }

  /** @returns whether a question was open: its button had the keyboard */
  private closeConfirmation(centerId: string, action: CenterSurveyAction): boolean {
    if (action !== 'validate-store-list' || this.confirming() !== centerId) {
      return false;
    }
    this.confirming.set(undefined);
    return true;
  }

  private async send(
    centerId: string,
    action: CenterSurveyAction,
    path: string,
    successText: string,
    fallbackAction: string,
  ): Promise<void> {
    const driveId = this.foodDriveId();
    if (driveId === undefined || this.isSending(centerId, action)) {
      return;
    }
    this.notice.set(undefined);
    this.error.set(undefined);
    this.pending.update((current) => [...current, { centerId, action }]);
    try {
      await firstValueFrom(
        this.http.post(
          `/api/food-drives/${encodeURIComponent(driveId)}/centers/${encodeURIComponent(centerId)}/${path}`,
          {},
        ),
      );
      if (this.foodDriveId() !== driveId) {
        return;
      }
      this.notice.set({ centerId, text: successText });
      this.closeConfirmation(centerId, action);
      this.focus(`survey-center-${centerId}`);
      this.changed.emit();
    } catch (error) {
      if (this.foodDriveId() !== driveId) {
        return;
      }
      this.error.set({
        centerId,
        text: explainParticipationRefusal(error, fallbackAction),
      });
      if (this.closeConfirmation(centerId, action)) {
        this.focus(`survey-center-${centerId}`);
      }
      this.refused.emit();
    } finally {
      if (this.foodDriveId() === driveId) {
        this.pending.update((current) =>
          current.filter((entry) => !(entry.centerId === centerId && entry.action === action)),
        );
      }
    }
  }
}
