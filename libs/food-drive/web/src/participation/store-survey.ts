import { DatePipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import type { StoreListView } from '@food-drive/food-drive-contract';
import type { ParticipatingStoreRow } from './merge-stores.js';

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
            class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-base-300 bg-base-100 p-4"
          >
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
  readonly stores = input.required<readonly ParticipatingStoreRow[]>();
  readonly lists = input.required<readonly StoreListView[]>();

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
}
