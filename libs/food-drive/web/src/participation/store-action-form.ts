import { HttpClient } from '@angular/common/http';
import { afterNextRender, Component, computed, DestroyRef, ElementRef, inject, input, linkedSignal, output, signal } from '@angular/core';
import { form, FormField, FormRoot, required } from '@angular/forms/signals';
import type { CenterNameView } from '@food-drive/food-drive-contract';
import { firstValueFrom } from 'rxjs';
import { explainParticipationRefusal, type ParticipatingStoreRow } from './merge-stores.js';

/** As the API names them: it says which ones are possible. */
export type StoreAction = 'correct-store-answer' | 'reassign-store' | 'add-store' | 'remove-store';

interface Words {
  title: string;
  hint?: string;
  reason?: string;
  missing: string;
  submit: string;
}

const WORDS: Record<StoreAction, Words> = {
  'correct-store-answer': {
    title: 'Nouvelle réponse pour',
    reason: 'Raison de la correction',
    missing: 'Écrivez la raison de la correction.',
    submit: 'Enregistrer la correction',
  },
  'reassign-store': {
    title: 'Confier à un autre centre :',
    hint: 'Ce changement est pour cette collecte seulement. Le magasin garde sa réponse, et les deux centres sont prévenus.',
    missing: 'Choisissez le centre qui s’en occupe.',
    submit: 'Confier le magasin',
  },
  'add-store': {
    title: 'Ajouter à la collecte :',
    hint: 'Son centre pourra aussitôt peser pour ce magasin.',
    reason: 'Raison de l’ajout',
    missing: 'Écrivez pourquoi ce magasin est ajouté.',
    submit: 'Ajouter le magasin',
  },
  'remove-store': {
    title: 'Retirer de la collecte :',
    hint: 'Son centre ne pourra plus peser pour ce magasin.',
    reason: 'Raison du retrait',
    missing: 'Écrivez pourquoi ce magasin est retiré.',
    submit: 'Retirer le magasin',
  },
};

/** What the administrator does on one store. */
@Component({
  selector: 'fd-store-action-form',
  imports: [FormField, FormRoot],
  template: `
    <form
      [formRoot]="fields"
      class="grid gap-4 rounded-xl border border-primary/40 bg-base-200 p-4"
    >
      <p class="text-base font-bold text-base-content">{{ words().title }} {{ store().name }}</p>

      @if (kind() === 'correct-store-answer') {
        <div class="flex flex-wrap gap-3" role="group" aria-label="Nouvelle réponse">
          <button
            class="btn fd-btn"
            [class]="participates() ? 'btn-primary' : 'border-slate-300 bg-base-100 text-primary'"
            type="button"
            [attr.aria-pressed]="participates()"
            (click)="participates.set(true)"
          >
            Participe
          </button>
          <button
            class="btn fd-btn"
            [class]="
              participates()
                ? 'border-slate-300 bg-base-100 text-base-content'
                : 'bg-neutral text-neutral-content border-neutral'
            "
            type="button"
            [attr.aria-pressed]="!participates()"
            (click)="participates.set(false)"
          >
            Ne participe pas
          </button>
        </div>
      }
      @if (words().hint; as hint) {
        <p class="text-base text-slate-700">{{ hint }}</p>
      }

      @if (kind() === 'reassign-store') {
        <div class="grid gap-2">
          <label class="text-base font-bold text-base-content" for="to-center">Centre qui s’en occupe</label>
          <select
            id="to-center"
            class="select fd-input w-full border-2 border-slate-500 bg-base-100 px-4"
            [formField]="fields.toCenterId"
            aria-describedby="to-center-problem"
            [attr.aria-invalid]="problemOf('toCenterId') !== ''"
          >
            <option value="">Choisissez un centre</option>
            @for (center of otherCenters(); track center.id) {
              <option [value]="center.id">{{ center.name }}</option>
            }
          </select>
          <p id="to-center-problem" class="text-base font-bold text-error">{{ problemOf('toCenterId') }}</p>
        </div>
      } @else {
        <div class="grid gap-2">
          <label class="text-base font-bold text-base-content" for="action-reason">{{ words().reason }}</label>
          <input
            id="action-reason"
            class="input fd-input w-full border-2 border-slate-500 bg-base-100 px-4"
            type="text"
            [formField]="fields.reason"
            aria-describedby="action-reason-hint action-reason-problem"
            [attr.aria-invalid]="problemOf('reason') !== ''"
          />
          <p id="action-reason-hint" class="text-base text-slate-700">N’écrivez aucun nom de personne.</p>
          <p id="action-reason-problem" class="text-base font-bold text-error">{{ problemOf('reason') }}</p>
        </div>
      }

      <div role="alert">
        @if (refusal(); as errorText) {
          <p class="fd-alert-error flex items-start gap-2 text-base">
            <span aria-hidden="true">!</span>
            <span>{{ errorText }}</span>
          </p>
        }
      </div>

      <div class="flex flex-wrap gap-3">
        <button class="btn btn-primary fd-btn" type="submit" [disabled]="saving()">
          {{ saving() ? 'Enregistrement en cours…' : words().submit }}
        </button>
        <button
          class="btn fd-btn border-slate-300 bg-base-100 text-base-content hover:bg-base-200"
          type="button"
          [disabled]="saving()"
          (click)="cancelled.emit()"
        >
          Annuler
        </button>
      </div>
    </form>
  `,
})
export class StoreActionForm {
  readonly foodDriveId = input.required<string>();
  readonly store = input.required<ParticipatingStoreRow>();
  readonly kind = input.required<StoreAction>();
  readonly centers = input<readonly CenterNameView[]>([]);
  /** What to tell the administrator, next to the store. */
  readonly done = output<string>();
  readonly cancelled = output<void>();
  readonly refused = output<void>();

  private readonly http = inject(HttpClient);
  private readonly element: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private isGone = false;

  /** A correction most often says the opposite of the present answer. */
  protected readonly participates = linkedSignal(() => this.store().status !== 'participates');
  protected readonly saving = signal(false);
  protected readonly refusal = signal('');
  private readonly model = signal({ reason: '', toCenterId: '' });
  protected readonly words = computed(() => WORDS[this.kind()]);
  protected readonly otherCenters = computed(() =>
    this.centers().filter(({ id }) => id !== this.store().centerId),
  );
  protected readonly fields = form(
    this.model,
    (path) => {
      required(path.reason, {
        message: () => this.words().missing,
        when: () => this.kind() !== 'reassign-store',
      });
      required(path.toCenterId, {
        message: () => this.words().missing,
        when: () => this.kind() === 'reassign-store',
      });
    },
    {
      submission: {
        action: () => this.save(),
        onInvalid: () => this.fields().errorSummary()[0]?.fieldTree().focusBoundControl(),
      },
    },
  );

  constructor() {
    afterNextRender(() => this.element.querySelector<HTMLElement>('button, select, input')?.focus());
    inject(DestroyRef).onDestroy(() => (this.isGone = true));
  }

  protected problemOf(name: 'reason' | 'toCenterId'): string {
    const field = this.fields[name]();
    return (field.touched() && field.errors()[0]?.message) || '';
  }

  private command(): { route: string; body: object; confirmation: string } {
    const { reason, toCenterId } = this.fields().value();
    switch (this.kind()) {
      case 'correct-store-answer':
        return {
          route: 'correction',
          body: { participates: this.participates(), reason },
          confirmation: 'Réponse corrigée.',
        };
      case 'reassign-store': {
        const center = this.centers().find(({ id }) => id === toCenterId);
        return {
          route: 'reassignment',
          body: { toCenterId },
          confirmation: `Magasin confié à ${center?.name ?? toCenterId}.`,
        };
      }
      case 'add-store':
        return { route: 'addition', body: { reason }, confirmation: 'Magasin ajouté à la collecte.' };
      case 'remove-store':
        return { route: 'removal', body: { reason }, confirmation: 'Magasin retiré de la collecte.' };
    }
  }

  private async save(): Promise<void> {
    if (this.saving()) {
      return;
    }
    this.refusal.set('');
    this.saving.set(true);
    const { route, body, confirmation } = this.command();
    try {
      const url = `/api/food-drives/${encodeURIComponent(this.foodDriveId())}/stores/${encodeURIComponent(this.store().id)}/${route}`;
      await firstValueFrom(this.http.post(url, body, { timeout: 15_000 }));
      // Another food drive was chosen meanwhile: this answer is about nothing on the screen.
      if (!this.isGone) {
        this.done.emit(confirmation);
      }
    } catch (error) {
      if (!this.isGone) {
        this.refusal.set(explainParticipationRefusal(error, 'L’action'));
        this.saving.set(false);
        this.refused.emit();
      }
    }
  }
}
