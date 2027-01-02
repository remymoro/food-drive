import { HttpClient, httpResource } from '@angular/common/http';
import { afterNextRender, afterRenderEffect, Component, computed, effect, inject, Injector, input, linkedSignal, output, signal, untracked, viewChild } from '@angular/core';
import { possibleActionsSchema, productsSchema, storesSchema, type FoodDriveView } from '@food-drive/food-drive-contract';
import { StoreIdentity } from '../participation/store-identity.js';
import { BASKET_STORE, type Basket, type BasketHandle } from './basket-store.js';
import { RefusedWeighing } from './refused-weighing.js';
import { StorePicker } from './store-picker.js';
import { StoreWeighings } from './store-weighings.js';
import { type Abandonment, WeighingQueue } from './weighing-queue.js';
import { WeighingEntry } from './weighing-entry.js';

/** What a center weighs, one store at a time. */
@Component({
  selector: 'fd-center-weighing',
  host: { '(document:focusin)': 'rememberQueueFocus($event)' },
  imports: [RefusedWeighing, StoreIdentity, StorePicker, StoreWeighings, WeighingEntry],
  template: `
    <section class="fd-card grid gap-6 p-5 sm:p-6" aria-labelledby="center-food-drive-title">
      <h2 id="center-food-drive-title" tabindex="-1" class="border-b border-base-300 pb-4 text-xl font-extrabold text-base-content">
        Pesée — {{ foodDrive().name }}
      </h2>

      @if (actions.error()) {
        <div class="fd-alert-error grid gap-3 sm:flex sm:items-center sm:justify-between" role="alert">
          <p>Impossible de savoir si vous pouvez peser.</p>
          <button
            class="btn fd-btn border-error bg-base-100 text-error hover:bg-red-100"
            type="button"
            (click)="actions.reload()"
          >
            Réessayer
          </button>
        </div>
      } @else if (actions.hasValue() && !canWeigh() && participating().length > 0) {
        <p class="rounded-lg border border-amber-300 bg-amber-50 p-4 text-base font-semibold text-warning">
          La saisie est fermée pour votre centre. Vous pouvez encore lire les pesées.
        </p>
      }

      @if (isBusyElsewhere()) {
        <p class="rounded-lg border border-amber-300 bg-amber-50 p-4 text-base font-semibold text-warning" role="alert">
          Une pesée est déjà ouverte dans un autre onglet de cet ordinateur. Continuez là-bas, ou
          fermez-le : la saisie s’ouvrira ici toute seule.
        </p>
      }

      @if (handle()?.queued(); as queued) {
        @if (queued.length > 0) {
          <section class="grid gap-3 rounded-xl border border-base-300 p-4" aria-labelledby="queued-title">
            <h3 id="queued-title" tabindex="-1" class="text-xl font-extrabold">Passages en attente d’envoi ({{ queued.length }})</h3>
            <ul class="grid gap-2">
              @for (item of queued; track item.basket.weighingId) {
                <li class="rounded-lg bg-base-200 p-3">
                  <fd-store-identity [name]="item.basket.store.name" [address]="item.basket.store.address" />
                  @if (item.refusal === undefined) {
                    <p>{{ item.basket.lines.length }} produit(s) — Gardé sur cet ordinateur, en attente du serveur.</p>
                  } @else if (sender(); as queue) {
                    <fd-refused-weighing [item]="item" [queue]="queue" (retried)="focusQueue()" (settled)="tellSettled($event)" />
                  }
                </li>
              }
            </ul>
            @if (hasPendingSends()) {
              <button type="button" class="btn fd-btn border-primary text-primary" (click)="retryQueue()">
                Réessayer les envois
              </button>
            }
          </section>
        }
      }
      @if (settled(); as text) {
        <p id="queue-settled" tabindex="-1" role="status" class="rounded-lg border border-base-300 bg-base-200 p-4 text-base font-semibold">
          {{ text }}
        </p>
      }
      @if (!hasPending() && !handle()?.queued()?.length && sender()?.confirmed()?.size) {
        <h3 id="queue-result-title" class="text-lg font-bold" tabindex="-1">Envois confirmés par le serveur</h3>
      }
      @for (passage of sender()?.confirmed()?.values() ?? []; track passage) {
        @if (passage.cancelled) {
          <p role="status">Passage n° {{ passage.number }} déjà annulé, non compté.</p>
        }
      }
      @if (basketReadFailed()) {
        <div class="fd-alert-error grid gap-3 sm:flex sm:items-center sm:justify-between" role="alert">
          <p>Impossible de lire le lot gardé sur cet ordinateur. Une nouvelle saisie pourrait remplacer un ancien lot.</p>
          <button class="btn fd-btn border-error bg-base-100 text-error hover:bg-red-100" type="button" (click)="retryBasket()">
            Réessayer la lecture du lot
          </button>
        </div>
      } @else if (chosen(); as store) {
        <div class="flex flex-wrap items-center justify-between gap-4 rounded-xl border-2 border-primary bg-[#e8f1fa] p-4">
          <div>
            <p class="text-base text-slate-700">{{ mayWeigh() || isResuming() ? 'Vous pesez pour' : 'Pesées de' }}</p>
            <fd-store-identity [name]="store.name" [address]="store.address" />
          </div>
          <button
            class="btn fd-btn border-slate-300 bg-base-100 text-primary hover:border-primary hover:bg-base-200"
            type="button"
            (click)="leaveStore()"
          >
            Changer de magasin
          </button>
          <div class="basis-full" role="alert">
            @if (isBlocked()) {
              <p class="fd-alert-error text-base">
                Ce lot n’est pas enregistré. Enregistrez-le, ou retirez ses produits, avant de changer de magasin.
              </p>
            }
          </div>
        </div>
        @if (mayWeigh() || isResuming()) {
          @if (products.hasValue() && handle() && sender(); as queue) {
            <fd-weighing-entry
              [handle]="handle()!"
              [queue]="queue"
              [mayWeigh]="mayWeigh()"
              [foodDriveId]="foodDrive().id"
              [store]="store"
              [products]="products.value()"
              (pending)="setPending($event)"
              (recorded)="weighings()?.reload()"
              (anotherStore)="leaveStore()"
            />
          } @else if (products.error()) {
            <div class="fd-alert-error grid gap-3 sm:flex sm:items-center sm:justify-between" role="alert">
              <p>Impossible de charger la liste des produits.</p>
              <button
                class="btn fd-btn border-error bg-base-100 text-error hover:bg-red-100"
                type="button"
                (click)="products.reload()"
              >
                Réessayer les produits
              </button>
            </div>
          } @else {
            <p class="text-base text-slate-700" role="status">Chargement des produits…</p>
          }
        }
        <fd-store-weighings
          [foodDriveId]="foodDrive().id"
          [storeId]="store.id"
          [products]="products.hasValue() ? products.value() : []"
          [canCancel]="canCancel()"
        />
      } @else if (stores.error()) {
        <div class="fd-alert-error grid gap-3 sm:flex sm:items-center sm:justify-between" role="alert">
          <p>Impossible de charger vos magasins.</p>
          <button
            class="btn fd-btn border-error bg-base-100 text-error hover:bg-red-100"
            type="button"
            (click)="stores.reload()"
          >
            Réessayer les magasins
          </button>
        </div>
      } @else if (!stores.hasValue() || (!actions.hasValue() && !actions.error()) || (!handle() && !isBusyElsewhere())) {
        <p class="text-base text-slate-700" role="status">Chargement de la pesée…</p>
      } @else if (participating().length === 0) {
        <p class="rounded-xl border border-base-300 p-5 text-base text-slate-700">
          Aucun de vos magasins ne participe à cette collecte.
        </p>
      } @else {
        <fd-store-picker [stores]="participating()" [canWeigh]="mayWeigh()" (chosen)="chosen.set($event)" />
      }
    </section>
  `,
})
export class CenterWeighing {
  readonly foodDrive = input.required<FoodDriveView>();
  /** Whose baskets these are: another account on this computer never sees them. */
  readonly owner = input.required<string>();
  readonly currentOwner = input<() => string | undefined>(() => this.owner());
  /** A store is chosen: nothing else should take the eye. */
  readonly focused = output<boolean>();

  private readonly foodDriveId = computed(() => this.foodDrive().id);
  protected readonly actions = httpResource(() => this.request('possible-actions'), {
    parse: possibleActionsSchema.parse,
  });
  protected readonly stores = httpResource(() => this.request('stores'), { parse: storesSchema.parse });

  protected readonly products = httpResource(() => this.request('products'), { parse: productsSchema.parse });

  private readonly centerActions = computed(() =>
    this.actions.hasValue() ? (this.actions.value().centers[0]?.actions ?? []) : [],
  );
  protected readonly canWeigh = computed(() => this.centerActions().includes('weigh'));
  /** The other tab has the lot: this one only reads meanwhile. */
  protected readonly mayWeigh = computed(() => this.canWeigh() && this.handle() !== undefined && !this.isBusyElsewhere());
  protected readonly canCancel = computed(() => this.centerActions().includes('cancel-weighing'));
  protected readonly weighings = viewChild(StoreWeighings);
  protected readonly participating = computed(() =>
    this.stores.hasValue() ? this.stores.value().filter(({ status }) => status === 'participates') : [],
  );
  private readonly basketKey = computed(() => `${this.owner()} ${this.foodDriveId()}`);
  protected readonly handle = signal<BasketHandle | undefined>(undefined);
  protected readonly isBusyElsewhere = signal(false);
  protected readonly basketReadFailed = signal(false);
  private readonly basketRetry = signal(0);

  /** Kept as it was chosen: a lot in progress does not depend on another read. */
  protected readonly chosen = linkedSignal<{ id: string; left?: Basket['store'] }, Basket['store'] | undefined>({
    source: () => ({ id: this.foodDriveId(), left: this.handle()?.basket?.store }),
    computation: ({ id, left }, previous) =>
      left ?? (id === previous?.source.id ? previous?.value : undefined),
  });
  /** A lot was left here: it is shown to the end, even if the entries were closed meanwhile. */
  protected readonly isResuming = linkedSignal(() => this.handle()?.basket !== undefined);
  protected readonly hasPending = signal(false);
  protected readonly isBlocked = signal(false);
  private readonly baskets = inject(BASKET_STORE);
  private readonly http = inject(HttpClient);
  protected readonly sender = signal<WeighingQueue | undefined>(undefined);
  protected readonly hasPendingSends = computed(() =>
    this.handle()?.queued().some(item => item.refusal === undefined) ?? false);
  private queueHadFocus = false;
  private readonly injector = inject(Injector);
  /** What became of the last lot that was settled by hand, until another one is weighed. */
  protected readonly settled = linkedSignal(() => {
    this.hasPending();
    this.basketKey();
    return '';
  });

  protected rememberQueueFocus(event: FocusEvent): void {
    this.queueHadFocus = event.target instanceof Element &&
      event.target.closest('[aria-labelledby="queued-title"]') !== null;
  }

  // The retry button disappears after acknowledgement or a definitive refusal.
  // Never steal focus if the volunteer has already moved to another control.
  private readonly restoreQueueFocus = afterRenderEffect(() => {
    if (this.hasPendingSends() || !this.queueHadFocus) return;
    this.queueHadFocus = false;
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest('[aria-labelledby="queued-title"]')) return;
    const title = document.getElementById('recorded-title') ??
      document.getElementById('queue-result-title') ??
      document.getElementById('queued-title');
    title?.focus();
  });

  private readonly sendQueued = effect((onCleanup) => {
    const handle = this.handle();
    const owner = this.owner();
    const driveId = this.foodDriveId();
    const currentOwner = this.currentOwner();
    this.sender.set(undefined);
    if (!handle || owner === '' || currentOwner() !== owner) return;
    let active = true;
    const queue = new WeighingQueue(this.http, handle, driveId,
      () => active && owner !== '' && currentOwner() === owner,
      () => this.weighings()?.reload(),
    );
    this.sender.set(queue);
    const online = () => { void queue.flush(); };
    window.addEventListener('online', online);
    onCleanup(() => {
      active = false;
      queue.dispose();
      this.queueHadFocus = false;
      window.removeEventListener('online', online);
    });
    untracked(online);
  });

  /** The button that was pressed leaves: the title of the list takes its place. */
  protected focusQueue(): void {
    document.getElementById('queued-title')?.focus();
  }

  protected tellSettled(result: Exclude<Abandonment, { outcome: 'kept' }>): void {
    this.settled.set(result.outcome === 'abandoned'
      ? `Le lot est abandonné : il ne compte pas.${result.other ? ` Le passage n° ${result.other.number} reste enregistré.` : ''}`
      : `Le serveur avait déjà ce lot : passage n° ${result.passage.number}${result.passage.cancelled ? ', annulé depuis' : ''}. Rien n’est perdu.`);
    afterNextRender(() => document.getElementById('queue-settled')?.focus(), { injector: this.injector });
  }

  protected retryQueue(): void {
    void this.sender()?.flush();
  }
  private readonly holdBasket = effect((onCleanup) => {
    const key = this.basketKey();
    this.basketRetry();
    const turn = new AbortController();
    onCleanup(() => turn.abort());
    this.handle.set(undefined);
    this.isBusyElsewhere.set(false);
    this.basketReadFailed.set(false);
    void this.baskets
      .open(key, () => { if (!turn.signal.aborted) this.isBusyElsewhere.set(true); }, turn.signal)
      .then((handle) => {
        if (!turn.signal.aborted) {
          this.isBusyElsewhere.set(false);
          this.handle.set(handle);
        }
      })
      .catch(() => {
        if (!turn.signal.aborted) {
          this.isBusyElsewhere.set(false);
          this.basketReadFailed.set(true);
          turn.abort(); // Give the lock back, so a retry can read the existing lot.
        }
      });
  });
  private readonly syncFocused = effect(() => this.focused.emit(this.chosen() !== undefined));

  protected retryBasket(): void {
    this.basketRetry.update((attempt) => attempt + 1);
  }

  reload(): void {
    this.actions.reload();
    this.stores.reload();
  }

  /** A lot that is not recorded belongs to its store: it is finished before another one. */
  protected leaveStore(): void {
    this.isBlocked.set(this.hasPending());
    if (!this.hasPending()) {
      this.chosen.set(undefined);
      this.isResuming.set(false);
      this.reload();
    }
  }

  protected setPending(isPending: boolean): void {
    this.hasPending.set(isPending);
    if (!isPending) {
      this.isBlocked.set(false);
    }
  }

  private request(part: string): { url: string; timeout: number } {
    return {
      url: `/api/food-drives/${encodeURIComponent(this.foodDriveId())}/${part}`,
      timeout: 15_000,
    };
  }
}
