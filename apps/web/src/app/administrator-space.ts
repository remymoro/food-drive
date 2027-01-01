import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { Component, computed, inject } from '@angular/core';
import { AdminFoodDrives } from '@food-drive/food-drive-web';
import { CurrentSession, SpaceHeader } from '@food-drive/identity-web';

@Component({
  selector: 'fd-administrator-space',
  imports: [SpaceHeader, AdminFoodDrives],
  template: `
    <fd-space-header />
    <main class="p-4">
      <h1 class="text-3xl font-bold text-primary">Administration</h1>
      <fd-admin-food-drives [canCreate]="session.account()?.role === 'administrator'"
        [foodDriveId]="selectedId()" (selectionChanged)="select($event)" />
    </main>
  `,
})
export class AdministratorSpace {
  protected readonly session = inject(CurrentSession);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly params = toSignal(this.route.paramMap, { initialValue: this.route.snapshot.paramMap });
  protected readonly selectedId = computed(() => this.params().get('id') ?? undefined);

  protected select(id: string | undefined): void {
    void this.router.navigate(id === undefined ? ['/admin'] : ['/admin/collectes', id]);
  }
}
