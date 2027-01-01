import { toSignal } from '@angular/core/rxjs-interop';
import { Component, computed, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { CenterStores } from '@food-drive/food-drive-web';
import { CurrentSession, SpaceHeader } from '@food-drive/identity-web';

@Component({
  selector: 'fd-center-space',
  imports: [SpaceHeader, CenterStores],
  template: `
    <fd-space-header />
    <main id="main-content" class="grid w-full gap-6 p-4 sm:p-6 lg:p-8">
      <header class="grid gap-1">
        <h1 class="text-3xl font-extrabold tracking-tight text-primary">Mon centre</h1>
        <p class="text-base text-slate-700">
          Recensement des magasins de votre centre ({{ session.account()?.login }}).
        </p>
      </header>
      <fd-center-stores
        [foodDriveId]="selectedId()"
        (selectionChanged)="select($event)"
      />
    </main>
  `,
})
export class CenterSpace {
  protected readonly session = inject(CurrentSession);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly params = toSignal(this.route.paramMap, {
    initialValue: this.route.snapshot.paramMap,
  });
  protected readonly selectedId = computed(() => this.params().get('id') ?? undefined);

  protected select(id: string | undefined): void {
    void this.router.navigate(id === undefined ? ['/centre'] : ['/centre/collectes', id]);
  }
}
