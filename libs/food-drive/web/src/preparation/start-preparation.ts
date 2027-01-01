import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { HttpClient, HttpErrorResponse, httpResource } from '@angular/common/http';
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
} from '@angular/core';
import {
  productsBeforeStartSchema,
  type FoodDriveView,
  type PossibleActionsView,
  type StoreListView,
} from '@food-drive/food-drive-contract';
import { firstValueFrom } from 'rxjs';

/** What is ready before the start, and what to do next. The API decides whether it can start. */
@Component({
  selector: 'fd-start-preparation',
  imports: [DatePipe, NgTemplateOutlet],
  template: `
    <ng-template #productList>
      @if (products.hasValue()) {
        @let list = products.value();
        @if (list.length === 0) {
          <p class="text-base text-slate-700">Aucun produit dans la liste.</p>
        } @else {
          <details class="rounded-lg bg-base-200 px-3 py-1" [open]="isConfirming()">
            <summary class="fd-num cursor-pointer py-2 text-base font-semibold text-primary">
              Relire la liste : {{ list.length }} {{ list.length > 1 ? 'produits' : 'produit' }}
            </summary>
            <ul class="grid gap-1.5 pb-2 text-base text-slate-700">
              @for (product of list; track product.id) {
                <li class="flex flex-wrap gap-x-3">
                  <span class="fd-num font-semibold">{{ product.code }}</span>&ngsp;
                  <span>{{ product.name }}</span>
                </li>
              }
            </ul>
          </details>
        }
      } @else if (products.error()) {
        <div class="fd-alert-error grid gap-3" role="alert">
          <p>Impossible de lire la liste des produits.</p>
          <button
            class="btn fd-btn justify-self-start border-error bg-base-100 text-error hover:bg-red-100"
            type="button"
            (click)="products.reload()"
          >
            Réessayer les produits
          </button>
        </div>
      } @else {
        <p class="text-base text-slate-700" role="status">Chargement des produits…</p>
      }
    </ng-template>
    <div class="grid gap-4">
      @if (isConfirming()) {
        <section
          class="grid gap-4 rounded-xl border-2 border-primary bg-base-100 p-4 sm:p-5"
          aria-labelledby="start-title"
        >
          <h3 id="start-title" class="text-xl font-extrabold text-base-content" tabindex="-1">
            Démarrer la collecte «&nbsp;{{ drive().name }}&nbsp;»&nbsp;?
          </h3>
          <ul class="grid list-disc gap-1.5 pl-5 text-base text-base-content">
            <li>La liste des produits ne changera plus.</li>
            <li>Les centres ne changeront plus leurs réponses.</li>
            <li>Les centres pourront commencer à peser.</li>
          </ul>
          <ng-container [ngTemplateOutlet]="productList" />
          <p class="text-base font-bold text-base-content">
            Les produits «&nbsp;Autres&nbsp;» sont-ils dans la liste&nbsp;? Ils servent à peser ce qui n’a pas de code.
          </p>
          @if (unvalidated(); as warning) {
            <p class="rounded-lg border border-amber-300 bg-amber-50 p-3 text-base text-warning">{{ warning }}</p>
          }
          <div role="alert">
            @if (refusal(); as message) {
              <p class="fd-alert-error flex items-start gap-2 text-base">
                <span aria-hidden="true">!</span>
                <span>{{ message }}</span>
              </p>
            }
          </div>
          <div class="flex flex-wrap gap-3">
            @if (canStart() && hasProducts()) {
              <button
                class="btn btn-primary fd-btn aria-disabled:opacity-60"
                type="button"
                [attr.aria-disabled]="isSending() || products.isLoading() || null"
                (click)="start()"
              >
                {{ isSending() ? 'Démarrage en cours…' : 'Oui, démarrer' }}
              </button>
            }
            @if (!isSending()) {
              <button
                class="btn fd-btn border-slate-300 bg-base-100 text-base-content hover:bg-base-200"
                type="button"
                (click)="cancel()"
              >
                Annuler
              </button>
            }
          </div>
        </section>
      } @else if (nextStep(); as step) {
        <section
          class="grid gap-1 rounded-xl border-2 border-primary bg-[#e8f1fa] p-4 sm:p-5"
          aria-labelledby="next-step-title"
        >
          <h3 id="next-step-title" class="text-base font-extrabold text-primary">Prochaine étape</h3>
          <p class="text-lg font-bold text-base-content">{{ step.what }}</p>
          @if (step.isTooEarly) {
            <p class="fd-num text-base text-slate-700">
              Démarrage possible à partir du {{ drive().startDay | date: 'dd/MM/yyyy' }}.
            </p>
          }
          @if (canStart()) {
            @if (unvalidated(); as warning) {
              <p class="text-base text-slate-700">{{ warning }}</p>
            }
            <button
              id="start-food-drive"
              class="btn btn-primary fd-btn mt-2 justify-self-start"
              type="button"
              [disabled]="isBusy()"
              (click)="confirm()"
            >
              Démarrer la collecte
            </button>
          }
        </section>
      }

      @if (!isConfirming()) {
        <section class="grid gap-3" aria-labelledby="planning-title">
          <h3 id="planning-title" class="text-xl font-extrabold text-base-content">Planification</h3>
          <ul class="grid gap-3">
            <li class="rounded-xl border border-base-300 bg-base-100 p-4">
              <strong class="text-base text-base-content">Dates</strong>
              <p class="fd-num text-base text-slate-700">
                Du {{ drive().startDay | date: 'dd/MM/yyyy' }} au {{ drive().endDay | date: 'dd/MM/yyyy' }}
              </p>
            </li>
            <li class="grid gap-2 rounded-xl border border-base-300 bg-base-100 p-4">
              <strong class="text-base text-base-content">Produits</strong>
              <ng-container [ngTemplateOutlet]="productList" />
            </li>
          </ul>
        </section>
      }
    </div>
  `,
})
export class StartPreparation {
  readonly drive = input.required<FoodDriveView>();
  /** Absent while it is unknown: no next step is made up meanwhile. */
  readonly actions = input<PossibleActionsView>();
  readonly lists = input<readonly StoreListView[]>();
  /** Another form is open on the screen. */
  readonly isBusy = input(false);
  readonly started = output<void>();
  readonly refused = output<void>();
  readonly formActive = output<boolean>();

  private readonly http = inject(HttpClient);
  private readonly injector = inject(Injector);
  private readonly driveId = computed(() => this.drive().id);
  protected readonly products = httpResource(
    () => ({
      url: `/api/food-drives/${encodeURIComponent(this.driveId())}/products-before-start`,
      timeout: 15_000,
    }),
    { parse: productsBeforeStartSchema.parse },
  );

  /** Stays at "started" until the food drive is read again: it cannot start twice. */
  private readonly step = linkedSignal<'closed' | 'confirming' | 'sending' | 'started'>(() => {
    this.driveId();
    return 'closed';
  });
  protected readonly isSending = computed(() => this.step() === 'sending');
  protected readonly isConfirming = computed(() => this.step() === 'confirming' || this.isSending());
  protected readonly refusal = linkedSignal(() => {
    this.driveId();
    return '';
  });
  private readonly syncFormActive = effect(() => this.formActive.emit(this.isConfirming()));

  protected readonly canStart = computed(
    () => this.step() !== 'started' && (this.actions()?.foodDrive.includes('start') ?? false),
  );
  protected readonly hasProducts = computed(
    () => this.products.hasValue() && this.products.value().length > 0,
  );
  /** Only a warning: a center that is late does not hold back the others. */
  protected readonly unvalidated = computed(() => {
    const names = (this.lists() ?? []).filter((list) => !list.validatedAt).map(({ name }) => name);
    if (names.length === 0) {
      return undefined;
    }
    const centers =
      names.length === 1 ? '1 centre n’a pas validé sa liste' : `${names.length} centres n’ont pas validé leur liste`;
    return `${centers}\u00a0: ${names.join(', ')}. Cela ne bloque pas le démarrage.`;
  });

  protected readonly nextStep = computed(() => {
    const actions = this.actions();
    if (actions === undefined || this.step() === 'started') {
      return undefined;
    }
    if (this.canStart()) {
      return { what: 'Relisez la liste des produits, puis démarrez la collecte.', isTooEarly: false };
    }
    const isTooEarly = actions.startRefusal === 'food-drive-start-too-early';
    return { what: isTooEarly ? this.surveyStep() : explain(actions.startRefusal), isTooEarly };
  });

  /** The products are read again: the administrator confirms the list of this very moment. */
  protected confirm(): void {
    if (!this.canStart() || this.isBusy()) {
      return;
    }
    this.refusal.set('');
    this.products.reload();
    this.step.set('confirming');
    this.focus('start-title');
  }

  protected cancel(): void {
    this.step.set('closed');
    this.focus('start-food-drive');
  }

  protected async start(): Promise<void> {
    if (this.step() !== 'confirming' || !this.canStart() || this.products.isLoading() || !this.hasProducts()) {
      return;
    }
    const id = this.driveId();
    this.refusal.set('');
    this.step.set('sending');
    try {
      const url = `/api/food-drives/${encodeURIComponent(id)}/start`;
      await firstValueFrom(this.http.post(url, {}, { timeout: 15_000 }));
      if (this.driveId() === id) {
        this.step.set('started');
        this.started.emit();
      }
    } catch (error) {
      if (this.driveId() === id) {
        this.step.set('confirming');
        this.refusal.set(explainStartRefusal(error));
        this.refused.emit();
      }
    }
  }

  private focus(id: string): void {
    afterNextRender(() => document.getElementById(id)?.focus(), { injector: this.injector });
  }

  private surveyStep(): string {
    const lists = this.lists() ?? [];
    return lists.length > 0 && lists.every(({ validatedAt }) => validatedAt !== undefined)
      ? 'Tous les centres ont validé leur liste.'
      : 'Les centres font le tour de leurs magasins.';
  }
}

const REASONS: Record<string, string> = {
  'food-drive-without-store': 'Il faut au moins un magasin participant pour démarrer.',
  'food-drive-without-product': 'Il faut au moins un produit dans la liste pour démarrer.',
};

/** A newer API may have reasons that this screen does not know. */
function explain(startRefusal: string | undefined): string {
  return REASONS[startRefusal ?? ''] ?? 'La collecte ne peut pas encore démarrer.';
}

function explainStartRefusal(error: unknown): string {
  const code: string | undefined = error instanceof HttpErrorResponse ? error.error?.code : undefined;
  const messages: Record<string, string> = {
    ...REASONS,
    'food-drive-start-too-early': 'Le premier jour de la collecte n’est pas encore arrivé.',
    'food-drive-not-in-preparation': 'Cette collecte n’est plus en préparation.',
    'food-drive-not-found': 'Cette collecte n’existe plus.',
    'not-allowed': 'Vous n’êtes pas autorisé à démarrer cette collecte.',
  };
  if (code !== undefined && messages[code]) {
    return messages[code];
  }
  if (error instanceof HttpErrorResponse && error.status >= 400 && error.status < 500 && error.status !== 408) {
    return 'Le démarrage a été refusé.';
  }
  return 'Le démarrage n’a pas pu être confirmé. Vérifiez l’état de la collecte avant de réessayer.';
}
