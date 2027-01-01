import { Component, inject } from '@angular/core';
import { CurrentSession } from '@food-drive/identity-web';

@Component({
  selector: 'fd-center-space',
  template: `
    <header class="bg-primary p-4 text-lg text-primary-content">
      Connecté : <strong>{{ session.account()?.login }}</strong>
    </header>
    <main class="p-4">
      <h1 class="text-3xl font-bold text-primary">Mon centre</h1>
    </main>
  `,
})
export class CenterSpace {
  protected readonly session = inject(CurrentSession);
}
