import { HttpClient } from '@angular/common/http';
import { afterNextRender, Component, computed, DestroyRef, effect, ElementRef, inject, Injector, input, type OnInit, output, signal, viewChild } from '@angular/core';
import { recordedWeighingSchema, type ProductView } from '@food-drive/food-drive-contract';
import { firstValueFrom } from 'rxjs';
import type { Basket, BasketHandle, BasketLine } from './basket-store.js';
import { endsDoubt, explainWeighingRefusal, isRecordedOtherwise, isRefused } from './explain-weighing-refusal.js';
import type { WeighingQueue } from './weighing-queue.js';
import { findProduct, readKilograms } from './read-entry.js';

const SCAN = 'Visez le code-barres avec la douchette, ou tapez le code puis « Suivant ».';

/** One delivery: a product, its weight, and again. Then the whole lot is recorded at once. */
@Component({
  selector: 'fd-weighing-entry',
  host: {
    '(document:keydown)': 'catchScan($event)',
    '(window:beforeunload)': 'warnBeforeLeaving($event)',
  },
  template: `
    @if (recordedNumber() || queuedId()) {
      <section class="grid gap-5 rounded-xl border-2 p-5" [class]="refusal() ? 'border-error bg-red-50' : recordedNumber() || confirmed() ? 'border-success bg-green-50' : 'border-primary bg-base-200'" aria-labelledby="recorded-title">
        <h3 id="recorded-title" class="text-2xl font-extrabold" [class]="refusal() ? 'text-error' : recordedNumber() || confirmed() ? 'text-success' : 'text-primary'" tabindex="-1" aria-live="polite">
          @if (recordedNumber(); as number) {
            Passage n°&nbsp;{{ number }} enregistré, merci&nbsp;!
          } @else if (confirmed(); as passage) {
            Passage n°&nbsp;{{ passage.number }} {{ passage.cancelled ? 'déjà annulé, non compté.' : 'enregistré, merci !' }}
          } @else if (refusal(); as reason) {
            Lot refusé : {{ reason }}
          } @else if (isAbandoned()) {
            Lot abandonné, non compté.
          } @else {
            Lot gardé en attente d’envoi.
          }
        </h3>
        @if (mayWeigh()) {
          <p class="text-lg text-base-content">D’où viennent les prochains dons&nbsp;?</p>
        }
        <div class="flex flex-wrap gap-3">
          @if (mayWeigh()) {
            <button class="btn btn-primary fd-btn" type="button" (click)="weighAgain()">
              Du même magasin
            </button>
          }
          <button
            class="btn fd-btn border-slate-300 bg-base-100 text-primary hover:border-primary hover:bg-base-200"
            type="button"
            (click)="anotherStore.emit()"
          >
            {{ mayWeigh() ? 'D’un autre magasin' : 'Voir un autre magasin' }}
          </button>
        </div>
      </section>
    } @else {
      <div class="grid gap-6">
        <p
          id="weighing-message"
          role="status"
          class="rounded-xl border-2 p-4 text-lg"
          [class]="messageClass[message().kind]"
        >
          {{ message().text }}
        </p>

        @if (!isInDoubt() && mayWeigh()) {
          <form class="grid gap-3" (submit)="submit($event)" autocomplete="off">
            <p class="text-base font-bold text-primary">
              Étape {{ product() ? '2 sur 2 : le poids' : '1 sur 2 : le produit' }}
            </p>
            <label for="weighing-field" class="text-2xl font-extrabold text-base-content sm:text-3xl">
              @if (product(); as scanned) {
                Combien pèse «&nbsp;{{ scanned.name }}&nbsp;»&nbsp;?
              } @else {
                Scannez un produit
              }
            </label>
            <div class="flex flex-wrap gap-3">
              <div class="relative min-w-0 flex-1 basis-60">
                <input
                  #field
                  id="weighing-field"
                  class="fd-num h-20 w-full rounded-xl border-4 border-primary bg-base-100 pr-16 pl-5 text-3xl font-extrabold text-base-content"
                  type="text"
                  maxlength="60"
                  spellcheck="false"
                  [attr.inputmode]="product() ? 'decimal' : 'text'"
                  [readOnly]="isSending()"
                  aria-describedby="weighing-message"
                />
                @if (product()) {
                  <span class="absolute top-1/2 right-5 -translate-y-1/2 text-2xl text-slate-700" aria-hidden="true">kg</span>
                }
              </div>
              <button class="btn btn-primary h-16 w-full px-8 text-xl font-bold sm:h-20 sm:w-auto" type="submit">
                {{ product() ? 'Ajouter' : 'Suivant' }}
              </button>
            </div>
            @if (product()) {
              <button
                class="link min-h-[2.75rem] justify-self-start text-base font-semibold text-primary"
                type="button"
                (click)="forgetProduct()"
              >
                Ce n’est pas ce produit
              </button>
            }
          </form>
        }

        <section class="grid gap-3" aria-labelledby="lot-title">
          <h3 id="lot-title" class="text-xl font-extrabold text-base-content">Ce lot</h3>
          <ul class="grid gap-2">
            @for (line of lines(); track $index) {
              <li class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-base-300 bg-base-100 px-4 py-3">
                <strong class="text-lg text-base-content">{{ line.product.name }}</strong>
                <span class="flex items-center gap-4">
                  <span class="fd-num text-2xl font-extrabold text-base-content">{{ shown(line) }}</span>
                  @if (!isInDoubt() && !isSending()) {
                    <button
                      class="btn fd-btn border-slate-300 bg-base-100 text-primary hover:border-primary hover:bg-base-200"
                      type="button"
                      [attr.aria-label]="'Retirer ' + line.product.name + ', ' + shown(line)"
                      (click)="remove(line)"
                    >
                      Retirer
                    </button>
                  }
                </span>
              </li>
            } @empty {
              <li class="rounded-xl border border-dashed border-slate-400 p-4 text-base text-slate-700">
                Rien pour l’instant. Chaque produit pesé s’ajoute ici.
              </li>
            }
          </ul>
          @if (lines().length > 0) {
            <p class="text-base font-semibold" [class]="keeping() === 'failed' ? 'text-error' : 'text-success'" role="status">
              @switch (keeping()) {
                @case ('kept') {
                  <span aria-hidden="true">✓</span> Gardé sur cet ordinateur, même si la page se ferme.
                }
                @case ('failed') {
                  Cet ordinateur ne peut pas garder ce lot : ne fermez pas la page avant de l’enregistrer.
                }
              }
            </p>
            <p class="text-base text-slate-700">
              À l’enregistrement, chaque poids est arrondi au kilo supérieur.
            </p>
            @if (mayWeigh() || isInDoubt()) {
              <button
                class="btn btn-primary min-h-16 text-xl font-bold aria-disabled:opacity-60"
                type="button"
                [attr.aria-disabled]="isSending() || null"
                (click)="record()"
              >
                {{ recordLabel() }}
              </button>
            }
          }
        </section>
      </div>
    }
  `,
})
export class WeighingEntry implements OnInit {
  readonly foodDriveId = input.required<string>();
  readonly store = input.required<Basket['store']>();
  /** Where the lot is kept. What was left there is shown again. */
  readonly handle = input.required<BasketHandle>();
  readonly queue = input.required<WeighingQueue>();
  /** The API authorizes new weighing; retrying an uncertain lot is a separate matter. */
  readonly mayWeigh = input.required<boolean>();
  readonly products = input.required<readonly ProductView[]>();
  readonly recorded = output<void>();
  readonly anotherStore = output<void>();
  /** Something is weighed and not recorded yet. */
  readonly pending = output<boolean>();

  private readonly http = inject(HttpClient);
  private readonly injector = inject(Injector);
  private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');
  private isGone = false;

  protected readonly product = signal<ProductView | undefined>(undefined);
  /** The last one first: this is the one to check. */
  protected readonly lines = signal<readonly BasketLine[]>([]);
  protected readonly message = signal<{ kind: 'hint' | 'good' | 'error'; text: string }>({ kind: 'hint', text: SCAN });
  protected readonly isSending = signal(false);
  /** The answer was lost: the very same lot must be sent again, or it could count twice. */
  protected readonly isInDoubt = signal(false);
  protected readonly recordedNumber = signal<number | undefined>(undefined);
  protected readonly queuedId = signal<string | undefined>(undefined);
  protected readonly confirmed = computed(() => {
    const id = this.queuedId();
    return id ? this.queue().confirmed().get(id) : undefined;
  });
  private readonly waiting = computed(() => this.handle().queued().find(item => item.basket.weighingId === this.queuedId()));
  protected readonly refusal = computed(() => this.waiting()?.refusal);
  protected readonly isAbandoned = computed(() =>
    this.queuedId() !== undefined && this.waiting() === undefined && this.confirmed() === undefined);
  /** "Kept" is only said after the disk confirmed the very last change. */
  protected readonly keeping = signal<'waiting' | 'kept' | 'failed'>('waiting');
  private changes = 0;
  /** Writes must finish in order: a previous editable copy must never arrive after the marker. */
  private writes: Promise<unknown> = Promise.resolve();
  private hasSavedCopy = false;
  private savedInDoubtId: string | undefined;
  private weighingId = crypto.randomUUID() as string;

  private readonly isPending = computed(() => this.product() !== undefined || this.lines().length > 0);
  private readonly syncPending = effect(() => this.pending.emit(this.isPending()));

  protected readonly recordLabel = computed(() => {
    if (this.isSending()) {
      return 'Enregistrement en cours…';
    }
    const count = this.lines().length;
    return this.isInDoubt()
      ? 'Réessayer d’enregistrer ce lot'
      : `Enregistrer ce lot (${count} ${count > 1 ? 'produits' : 'produit'})`;
  });
  protected readonly messageClass = {
    hint: 'border-base-300 bg-base-200 text-base-content',
    good: 'border-success bg-green-50 font-semibold text-success',
    error: 'border-error bg-red-50 font-bold text-error',
  };

  constructor() {
    this.focusField();
    inject(DestroyRef).onDestroy(() => (this.isGone = true));
  }

  ngOnInit(): void {
    const { basket } = this.handle();
    if (basket === undefined) {
      return;
    }
    this.hasSavedCopy = true;
    this.savedInDoubtId = basket.isInDoubt ? basket.weighingId : undefined;
    this.weighingId = basket.weighingId;
    this.lines.set(basket.lines);
    this.isInDoubt.set(basket.isInDoubt);
    this.keeping.set('kept');
    this.say(
      basket.isInDoubt ? 'error' : 'hint',
      basket.isInDoubt
        ? 'Ce lot a été envoyé, mais sa réponse s’est perdue. Réessayez : il ne sera pas compté deux fois.'
        : 'Voici le lot que vous aviez commencé. Vérifiez les produits avant de continuer.',
    );
  }

  protected submit(event: Event): void {
    event.preventDefault();
    const field = this.field()?.nativeElement;
    if (field === undefined || this.isSending() || !this.mayWeigh() || this.isInDoubt()) {
      return;
    }
    const typed = field.value.trim();
    field.value = '';
    const product = this.product();
    if (product === undefined) {
      this.readCode(typed);
    } else {
      this.readWeight(product, typed);
    }
    this.focusField();
  }

  private readCode(typed: string): void {
    if (typed === '') {
      this.say('hint', SCAN);
      return;
    }
    const product = findProduct(this.products(), typed);
    if (product === undefined) {
      this.say(
        'error',
        `Ce code n’est pas dans la liste de la collecte. Reçu\u00a0:\u00a0«\u00a0${typed}\u00a0». Scannez à nouveau. Si cela continue, appelez le responsable.`,
      );
      return;
    }
    this.product.set(product);
    this.say('good', 'Posez le produit sur la balance, puis recopiez le poids.');
  }

  private readWeight(product: ProductView, typed: string): void {
    const kilograms = readKilograms(typed);
    if (kilograms === undefined) {
      const isProduct = findProduct(this.products(), typed) !== undefined;
      this.say(
        'error',
        isProduct
          ? `Attendez : il manque le poids de « ${product.name} ». Tapez-le, puis scannez le produit suivant.`
          : 'Ce poids n’est pas possible. Tapez un nombre au-dessus de 0 et de 2 000 au plus, par exemple 12 ou 12,3.',
      );
      return;
    }
    const line = { product, kilograms };
    this.lines.update((lines) => [line, ...lines]);
    void this.keep();
    this.product.set(undefined);
    this.say('good', `${product.name}, ${this.shown(line)} : c’est noté. Scannez le produit suivant, ou enregistrez ce lot.`);
  }

  protected forgetProduct(): void {
    this.product.set(undefined);
    this.say('hint', SCAN);
    this.focusField();
  }

  protected remove(line: BasketLine): void {
    this.lines.update((lines) => lines.filter((other) => other !== line));
    // What is left is another lot: the server may already know the one before.
    this.weighingId = crypto.randomUUID();
    void this.keep();
    this.say('good', `${line.product.name}, ${this.shown(line)} : retiré de ce lot.`);
    this.focusField();
  }

  protected shown({ kilograms }: BasketLine): string {
    return `${kilograms.toLocaleString('fr-FR', { maximumFractionDigits: 20 })} kg`;
  }

  protected async record(): Promise<void> {
    const waiting = this.product();
    if (waiting !== undefined) {
      this.say('error', `Il manque encore le poids de « ${waiting.name} ».`);
      this.focusField();
      return;
    }
    if (this.isSending() || this.lines().length === 0 || (!this.mayWeigh() && !this.isInDoubt())) {
      return;
    }
    const wasInDoubt = this.isInDoubt();
    this.isSending.set(true);
    this.say('hint', 'Enregistrement en cours…');
    await this.writes;
    if (this.isGone) return;
    const handle = this.handle();
    const { id, name, address } = this.store();
    const basket = { weighingId: this.weighingId, store: { id, name, address }, lines: this.lines(), isInDoubt: wasInDoubt };
    try {
      await handle.enqueue(basket);
    } catch {
      // Only a never-saved lot may still be sent directly while the page is open.
      // An existing copy must not be left editable after a failed transfer.
      if (this.hasSavedCopy || handle.queued().length > 0 || !handle.isOpen || !navigator.onLine) {
        this.isSending.set(false);
        this.keeping.set('failed');
        this.say('error', 'Impossible de préparer l’envoi de ce lot. Le stockage n’a pas confirmé : réessayez sans fermer la page.');
        return;
      }
      await this.recordWithoutStorage(wasInDoubt);
      return;
    }
    const queuedId = basket.weighingId;
    if (this.isGone) return;
    this.hasSavedCopy = false;
    this.savedInDoubtId = undefined;
    this.isInDoubt.set(false);
    this.lines.set([]);
    this.weighingId = crypto.randomUUID();
    this.keeping.set('kept');
    this.queuedId.set(queuedId);
    this.isSending.set(false);
    this.focus('recorded-title');
    void this.queue().flush(wasInDoubt ? undefined : queuedId);
  }

  private async recordWithoutStorage(wasInDoubt: boolean): Promise<void> {
    // Before it leaves: if this computer stops now, the lot comes back as it was sent.
    const kept = await this.keep(true);
    if (this.isGone || !this.queue().canSend()) {
      this.isSending.set(false);
      return;
    }
    // With no earlier disk copy there is nothing editable to come back after a crash.
    // Otherwise an unsuccessful marker must stop the send, rather than restart that old draft.
    if (!kept && this.hasSavedCopy && !(wasInDoubt && this.savedInDoubtId === this.weighingId)) {
      this.isSending.set(false);
      this.say('error', 'Impossible de préparer l’envoi de ce lot. Le stockage n’a pas confirmé : réessayez sans fermer la page.');
      return;
    }
    // In the order of the scale, like the sheet of paper that it replaces.
    const lines = [...this.lines()].reverse().map(({ product, kilograms }) => ({ productId: product.id, kilograms }));
    const url = `/api/food-drives/${encodeURIComponent(this.foodDriveId())}/stores/${encodeURIComponent(this.store().id)}/weighings/${this.weighingId}`;
    try {
      const answer = await firstValueFrom(this.http.put(url, { lines }, { timeout: 15_000 }));
      const { number } = recordedWeighingSchema.parse(answer);
      if (this.isGone) {
        return;
      }
      this.isInDoubt.set(false);
      this.lines.set([]);
      this.weighingId = crypto.randomUUID();
      void this.keep();
      this.recordedNumber.set(number);
      this.focus('recorded-title');
      this.recorded.emit();
    } catch (error) {
      if (this.isGone) {
        return;
      }
      if (isRecordedOtherwise(error)) {
        this.isInDoubt.set(false);
        void this.keep();
        this.say(
          'error',
          'Un passage est déjà enregistré pour ce lot, avec un autre contenu. Comparez avec la liste des passages, puis retirez d’ici ce qui est déjà enregistré.',
        );
        // The list on the screen may be older than this weighing.
        this.recorded.emit();
      } else if (wasInDoubt && isRefused(error) && !endsDoubt(error)) {
        this.say(
          'error',
          'On ne sait pas encore si ce lot est enregistré. Réessayez : il ne sera pas compté deux fois.',
        );
      } else if (isRefused(error)) {
        this.isInDoubt.set(false);
        void this.keep();
        this.say('error', `Rien n’est enregistré, ce lot reste affiché ici. ${explainWeighingRefusal(error)}`);
      } else {
        this.isInDoubt.set(true);
        this.say(
          'error',
          'Le serveur n’a pas répondu. Ne fermez pas cette page, et réessayez : ce lot ne sera pas compté deux fois.',
        );
      }
    } finally {
      this.isSending.set(false);
    }
  }

  /** Goes on when it fails: the lot is still on the screen, which then says not to close it. */
  private async keep(isInDoubt = false): Promise<boolean> {
    const change = ++this.changes;
    this.keeping.set('waiting');
    const lines = this.lines();
    const { id, name, address } = this.store();
    const basket = { weighingId: this.weighingId, store: { id, name, address }, lines, isInDoubt };
    const handle = this.handle();
    const write = this.writes.then(async () => {
      try {
        await handle.keep(lines.length > 0 ? basket : undefined);
        this.hasSavedCopy = lines.length > 0;
        this.savedInDoubtId = this.hasSavedCopy && isInDoubt ? basket.weighingId : undefined;
        return true;
      } catch {
        return false;
      }
    });
    this.writes = write;
    const kept = await write;
    if (change === this.changes) {
      this.keeping.set(kept ? 'kept' : 'failed');
    }
    return kept;
  }

  protected weighAgain(): void {
    if (!this.mayWeigh()) return;
    this.recordedNumber.set(undefined);
    this.queuedId.set(undefined);
    this.say('hint', SCAN);
    this.focusField();
  }

  /** A reader of bar codes types like a keyboard: what it sends must not be lost elsewhere. */
  protected catchScan(event: KeyboardEvent): void {
    const field = this.field()?.nativeElement;
    const isTyping = event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement;
    if (field && !isTyping && !event.ctrlKey && !event.metaKey && !event.altKey && event.key.length === 1 && event.key !== ' ') {
      field.focus();
    }
  }

  protected warnBeforeLeaving(event: Event): void {
    if (this.product() !== undefined || (this.lines().length > 0 && this.keeping() !== 'kept')) {
      event.preventDefault();
    }
  }

  private say(kind: 'hint' | 'good' | 'error', text: string): void {
    this.message.set({ kind, text });
  }

  private focusField(): void {
    this.focus('weighing-field');
  }

  private focus(id: string): void {
    afterNextRender(() => document.getElementById(id)?.focus(), { injector: this.injector });
  }
}
