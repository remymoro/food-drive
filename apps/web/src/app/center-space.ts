import { toSignal } from '@angular/core/rxjs-interop';
import { afterNextRender, Component, computed, inject, Injector, linkedSignal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { CenterFoodDrives, CenterNotifications } from '@food-drive/food-drive-web';
import { CurrentSession, SpaceHeader } from '@food-drive/identity-web';

@Component({
  selector: 'fd-center-space',
  imports: [SpaceHeader, CenterFoodDrives, CenterNotifications],
  template: `
    <fd-space-header />
    <main id="main-content" class="grid w-full gap-6 p-4 sm:p-6 lg:p-8">
      <header class="grid gap-3">
        <div class="grid gap-1">
          <h1 class="text-3xl font-extrabold tracking-tight text-primary">Mon centre</h1>
          <p class="text-base text-slate-700">
            Choisissez une collecte pour répondre pour vos magasins ou pour peser.
          </p>
        </div>
        @if (!isWeighing()) {
          <fd-center-notifications (foodDriveSelected)="openFromNotification($event)" />
        }
      </header>
      <fd-center-food-drives
        [foodDriveId]="selectedId()"
        [owner]="session.account()?.accountId ?? ''"
        [currentOwner]="currentOwner"
        (selectionChanged)="select($event)"
        (weighingActive)="isWeighing.set($event)"
      />
    </main>
  `,
})
export class CenterSpace {
  protected readonly session = inject(CurrentSession);
  protected readonly currentOwner = () => this.session.account()?.accountId;
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly params = toSignal(this.route.paramMap, {
    initialValue: this.route.snapshot.paramMap,
  });
  protected readonly selectedId = computed(() => this.params().get('id') ?? undefined);
  protected readonly isWeighing = linkedSignal(() => {
    this.selectedId();
    return false;
  });

  protected select(id: string): void {
    void this.router.navigate(['/centre/collectes', id]);
  }

  protected openFromNotification(id: string): void {
    void this.router.navigate(['/centre/collectes', id]);
    afterNextRender(() => document.getElementById('center-food-drive-title')?.focus(), {
      injector: this.injector,
    });
  }
}
