import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, inject, input, linkedSignal, output, signal } from '@angular/core';
import { form, FormField, FormRoot, required } from '@angular/forms/signals';
import { createdFoodDriveSchema, type FoodDriveView } from '@food-drive/food-drive-contract';
import { firstValueFrom } from 'rxjs';

@Component({
  selector: 'fd-food-drive-form',
  imports: [FormField, FormRoot],
  template: `
    <form [formRoot]="fields" class="fd-card grid max-w-xl gap-5 p-5 sm:p-6">
      <h3 class="border-b border-base-300 pb-3 text-xl font-extrabold text-base-content">
        {{ drive() ? 'Modifier la collecte' : 'Créer une collecte' }}
      </h3>
      @for (field of inputs; track field.name) {
        <div class="grid gap-2">
          <label class="text-base font-bold text-base-content" [for]="field.name">
            {{ field.label }}
          </label>
          <input
            class="input fd-input w-full border-2 border-slate-400 bg-base-100 px-4"
            [id]="field.name"
            [type]="field.type"
            [formField]="fields[field.name]"
            [attr.aria-describedby]="field.name + '-problem'"
            [attr.aria-invalid]="problem(field.name) !== ''"
          />
          <p class="text-base font-bold text-error" [id]="field.name + '-problem'">
            {{ problem(field.name) }}
          </p>
        </div>
      }
      <div role="alert">
        @if (refusal(); as message) {
          <p class="fd-alert-error flex items-start gap-2 text-base">
            <span aria-hidden="true">!</span>
            <span>{{ message }}</span>
          </p>
        }
      </div>
      @if (!allowed()) {
        <p class="rounded-lg border border-amber-300 bg-amber-50 p-3 text-base font-semibold text-warning">
          La modification n’est pas autorisée actuellement.
        </p>
      }
      <div class="flex flex-wrap gap-3 pt-1">
        <button
          type="submit"
          class="btn btn-primary fd-btn"
          [disabled]="!allowed() || fields().submitting()"
        >
          {{ fields().submitting() ? 'Enregistrement en cours…' : 'Enregistrer' }}
        </button>
        <button
          type="button"
          class="btn fd-btn border-slate-300 bg-base-100 text-base-content hover:bg-base-200"
          [disabled]="fields().submitting()"
          (click)="cancelled.emit()"
        >
          Annuler
        </button>
      </div>
    </form>
  `,
})
export class FoodDriveForm {
  readonly drive = input<FoodDriveView>();
  readonly allowed = input(false);
  readonly saved = output<void>();
  readonly cancelled = output<void>();
  readonly refused = output<void>();
  private readonly http = inject(HttpClient);
  protected readonly refusal = signal('');
  protected readonly inputs = [
    { name: 'name', label: 'Nom de la collecte', type: 'text' },
    { name: 'startDay', label: 'Premier jour', type: 'date' },
    { name: 'endDay', label: 'Dernier jour', type: 'date' },
  ] as const;
  private readonly model = linkedSignal(() => {
    const drive = this.drive();
    return { name: drive?.name ?? '', startDay: drive?.startDay ?? '', endDay: drive?.endDay ?? '' };
  });
  protected readonly fields = form(this.model, path => {
    required(path.name, { message: 'Écrivez le nom de la collecte.' });
    required(path.startDay, { message: 'Choisissez le premier jour.' });
    required(path.endDay, { message: 'Choisissez le dernier jour.' });
  }, {
    submission: {
      action: () => this.save(),
      onInvalid: () => this.fields().errorSummary()[0]?.fieldTree().focusBoundControl(),
    },
  });
  protected problem(name: 'name' | 'startDay' | 'endDay'): string {
    const field = this.fields[name]();
    return (field.touched() && field.errors()[0]?.message) || '';
  }
  private async save(): Promise<void> {
    if (!this.allowed()) return;
    this.refusal.set('');
    const drive = this.drive();
    const body = this.fields().value();
    try {
      if (drive) {
        await firstValueFrom(this.http.put(`/api/food-drives/${encodeURIComponent(drive.id)}`, body, { timeout: 15_000 }));
      } else {
        createdFoodDriveSchema.parse(await firstValueFrom(this.http.post('/api/food-drives', body, { timeout: 15_000 })));
      }
      this.saved.emit();
    } catch (error) {
      this.refusal.set(explainRefusal(error));
      this.refused.emit();
    }
  }
}

function explainRefusal(error: unknown): string {
  const messages: Record<string, string> = {
    'food-drive-year-taken': 'Une collecte existe déjà pour cette année.',
    'food-drive-start-in-past': 'Le premier jour ne peut pas être dans le passé.',
    'food-drive-name-required': 'Écrivez le nom de la collecte.',
    'food-drive-name-too-long': 'Le nom doit contenir au plus 100 caractères.',
    'calendar-day-invalid': 'Vérifiez les dates de la collecte.',
    'period-end-not-after-start': 'Le dernier jour doit être après le premier jour.',
    'food-drive-not-in-preparation': 'La collecte n’est plus en préparation. Vos changements ne sont pas enregistrés.',
    'food-drive-not-found': 'Cette collecte n’existe plus.',
    'not-allowed': 'Vous n’êtes pas autorisé à modifier cette collecte.',
    'request-invalid': 'Vérifiez les informations de la collecte.',
  };
  if (error instanceof HttpErrorResponse && messages[error.error?.code]) return messages[error.error.code];
  if (error instanceof HttpErrorResponse && error.status >= 400 && error.status < 500 && error.status !== 408) {
    return 'L’enregistrement a été refusé. Vos informations restent ici.';
  }
  return 'L’enregistrement n’a pas pu être confirmé. Vos informations restent ici. Vérifiez la liste avant de réessayer.';
}
