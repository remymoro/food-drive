import { afterNextRender, Component, computed, inject, Injector, input, output, signal } from '@angular/core';
import type { StoreView } from '@food-drive/food-drive-contract';
import { StoreIdentity } from '../participation/store-identity.js';

/** Which store the food comes from. Two stores may have the same name: the address decides. */
@Component({
  selector: 'fd-store-picker',
  imports: [StoreIdentity],
  template: `
    @if (candidate(); as store) {
      <section class="grid gap-5" aria-labelledby="confirm-store-title">
        <h3 id="confirm-store-title" class="text-2xl font-extrabold text-base-content" tabindex="-1">
          C’est bien ce magasin&nbsp;?
        </h3>
        <div class="grid gap-3 rounded-xl border-2 border-primary bg-[#e8f1fa] p-5 text-lg">
          <fd-store-identity [name]="store.name" [address]="store.address" />
          @if (hasTwin(store)) {
            <p class="text-base font-bold text-warning">
              Un autre magasin porte le même nom : vérifiez l’adresse.
            </p>
          }
        </div>
        <div class="flex flex-wrap gap-3">
          <button class="btn btn-primary fd-btn" type="button" (click)="chosen.emit(store.id)">
            Oui, c’est ce magasin
          </button>
          <button
            class="btn fd-btn border-slate-300 bg-base-100 text-primary hover:border-primary hover:bg-base-200"
            type="button"
            (click)="ask(undefined)"
          >
            Non, choisir un autre
          </button>
        </div>
      </section>
    } @else {
      <section class="grid gap-4" aria-labelledby="pick-store-title">
        <h3 id="pick-store-title" class="text-2xl font-extrabold text-base-content" tabindex="-1">
          {{ canWeigh() ? 'De quel magasin viennent les dons ?' : 'Voir les pesées d’un magasin' }}
        </h3>
        <ul class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          @for (store of stores(); track store.id) {
            <li class="grid content-between gap-4 rounded-xl border border-base-300 bg-base-100 p-5">
              <div class="grid gap-2">
                <fd-store-identity [id]="'pick-' + store.id" [name]="store.name" [address]="store.address" />
                @if (hasTwin(store)) {
                  <p class="text-base font-bold text-warning">Même nom qu’un autre : regardez l’adresse.</p>
                }
                <p class="fd-num text-base text-slate-700">
                  @if (store.weighings === 0) {
                    Rien de pesé pour l’instant
                  } @else {
                    {{ store.weighings }} {{ store.weighings > 1 ? 'passages' : 'passage' }} ·
                    {{ store.kilograms }} kg
                  }
                </p>
              </div>
              <button
                class="btn btn-primary fd-btn w-full"
                type="button"
                [attr.aria-describedby]="'pick-' + store.id"
                (click)="canWeigh() ? ask(store.id) : chosen.emit(store.id)"
              >
                {{ canWeigh() ? 'Peser pour ce magasin' : 'Voir ses pesées' }}
              </button>
            </li>
          }
        </ul>
      </section>
    }
  `,
})
export class StorePicker {
  readonly stores = input.required<readonly StoreView[]>();
  readonly canWeigh = input(false);
  readonly chosen = output<string>();

  private readonly injector = inject(Injector);
  private readonly candidateId = signal<string | undefined>(undefined);
  protected readonly candidate = computed(() =>
    this.stores().find(({ id }) => id === this.candidateId()),
  );

  protected hasTwin({ id, name }: StoreView): boolean {
    return this.stores().some((other) => other.id !== id && other.name === name);
  }

  protected ask(storeId: string | undefined): void {
    this.candidateId.set(storeId);
    const title = storeId === undefined ? 'pick-store-title' : 'confirm-store-title';
    afterNextRender(() => document.getElementById(title)?.focus(), { injector: this.injector });
  }
}
