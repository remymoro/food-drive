import { HttpClient } from '@angular/common/http';
import { afterNextRender, Component, DestroyRef, ElementRef, inject, input, linkedSignal, output, signal } from '@angular/core';
import { form, FormField, FormRoot, required } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';
import { explainParticipationRefusal, type ParticipatingStoreRow } from './merge-stores.js';

/** What the administrator does on one store. It always says why. */
@Component({
  selector: 'fd-store-action-form',
  imports: [FormField, FormRoot],
  template: `
    <form
      [formRoot]="fields"
      class="grid gap-4 rounded-xl border border-primary/40 bg-base-200 p-4"
    >
      <fieldset class="grid gap-2">
        <legend class="text-base font-bold text-base-content">
          Nouvelle réponse pour {{ store().name }}
        </legend>
        <div class="flex flex-wrap gap-3">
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
      </fieldset>

      <div class="grid gap-2">
        <label class="text-base font-bold text-base-content" for="correction-reason">
          Raison de la correction
        </label>
        <input
          id="correction-reason"
          class="input fd-input w-full border-2 border-slate-500 bg-base-100 px-4"
          type="text"
          [formField]="fields.reason"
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
        <button class="btn btn-primary fd-btn" type="submit" [disabled]="saving()">
          {{ saving() ? 'Correction en cours…' : 'Enregistrer la correction' }}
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
  private readonly model = signal({ reason: '' });
  protected readonly fields = form(
    this.model,
    (path) => {
      required(path.reason, { message: 'Écrivez la raison de la correction.' });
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

  protected reasonProblem(): string {
    const field = this.fields.reason();
    return (field.touched() && field.errors()[0]?.message) || '';
  }

  private async save(): Promise<void> {
    if (this.saving()) {
      return;
    }
    this.refusal.set('');
    this.saving.set(true);
    const body = { participates: this.participates(), reason: this.fields().value().reason };
    try {
      const url = `/api/food-drives/${encodeURIComponent(this.foodDriveId())}/stores/${encodeURIComponent(this.store().id)}/correction`;
      await firstValueFrom(this.http.post(url, body, { timeout: 15_000 }));
      // Another food drive was chosen meanwhile: this answer is about nothing on the screen.
      if (!this.isGone) {
        this.done.emit('Réponse corrigée.');
      }
    } catch (error) {
      if (!this.isGone) {
        this.refusal.set(explainParticipationRefusal(error, 'La correction'));
        this.saving.set(false);
        this.refused.emit();
      }
    }
  }
}
