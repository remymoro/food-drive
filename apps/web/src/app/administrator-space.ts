import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { Component, computed, inject, signal } from '@angular/core';
import { AdminFoodDrives } from '@food-drive/food-drive-web';
import { CurrentSession, SpaceHeader } from '@food-drive/identity-web';

@Component({
  selector: 'fd-administrator-space',
  imports: [SpaceHeader, AdminFoodDrives],
  template: `
    <fd-space-header />
    <div class="grid w-full lg:grid-cols-[220px_1fr]">
      <nav
        class="border-b border-base-300 bg-base-100 p-3 lg:min-h-[calc(100dvh-4.25rem)] lg:border-r lg:border-b-0 lg:p-4"
        aria-label="Navigation de l’administration"
      >
        <ul class="flex flex-wrap gap-2 lg:flex-col">
          <li>
            <a
              class="flex min-h-[3rem] items-center rounded-lg border-l-4 border-primary bg-[#e8f1fa] px-3 font-bold text-primary aria-disabled:opacity-60"
              href="/admin"
              aria-current="page"
              [attr.aria-disabled]="formOpen() || null"
              (click)="openCollections($event)"
            >
              Collectes
            </a>
          </li>
        </ul>
      </nav>
      <main id="main-content" class="min-w-0 p-4 sm:p-6 lg:p-8">
        <header class="mb-6 grid gap-1">
          <h1 class="text-3xl font-extrabold tracking-tight text-primary">Administration</h1>
          <p class="text-base text-slate-700">
            Préparez les collectes et suivez l’avancement des centres.
          </p>
        </header>
        <fd-admin-food-drives
          [canCreate]="session.account()?.role === 'administrator'"
          [foodDriveId]="selectedId()"
          (selectionChanged)="select($event)"
          (formActive)="formOpen.set($event)"
        />
      </main>
    </div>
  `,
})
export class AdministratorSpace {
  protected readonly session = inject(CurrentSession);
  protected readonly formOpen = signal(false);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly params = toSignal(this.route.paramMap, { initialValue: this.route.snapshot.paramMap });
  protected readonly selectedId = computed(() => this.params().get('id') ?? undefined);

  protected select(id: string | undefined): void {
    void this.router.navigate(id === undefined ? ['/admin'] : ['/admin/collectes', id]);
  }

  /** Prevents losing an open create/edit form when clicking the navigation link. */
  protected openCollections(event: MouseEvent): void {
    event.preventDefault();
    if (!this.formOpen()) {
      this.select(undefined);
    }
  }
}
