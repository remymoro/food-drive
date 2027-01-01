import { Component, inject } from '@angular/core';
import { CurrentSession } from '@food-drive/identity-web';

@Component({
  selector: 'fd-administrator-space',
  template: `
    <header class="bg-primary p-4 text-lg text-primary-content">
      Connecté : <strong>{{ session.account()?.login }}</strong>
    </header>
    <main class="p-4">
      <h1 class="text-3xl font-bold text-primary">Administration</h1>
    </main>
  `,
})
export class AdministratorSpace {
  protected readonly session = inject(CurrentSession);
}
