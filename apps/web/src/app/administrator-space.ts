import { Component, inject } from '@angular/core';
import { AdminFoodDrives } from '@food-drive/food-drive-web';
import { CurrentSession, SpaceHeader } from '@food-drive/identity-web';

@Component({
  selector: 'fd-administrator-space',
  imports: [SpaceHeader, AdminFoodDrives],
  template: `
    <fd-space-header />
    <main class="p-4">
      <h1 class="text-3xl font-bold text-primary">Administration</h1>
      <fd-admin-food-drives [canCreate]="session.account()?.role === 'administrator'" />
    </main>
  `,
})
export class AdministratorSpace {
  protected readonly session = inject(CurrentSession);
}
