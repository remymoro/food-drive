import { Component, inject } from '@angular/core';
import { CurrentSession, SignInPage } from '@food-drive/identity-web';

/** The whole site. Once signed in, there is no screen yet. */
@Component({
  selector: 'fd-root',
  imports: [SignInPage],
  template: `
    @if (session.account(); as account) {
      <main class="grid gap-2 p-4 text-lg">
        <h1 class="text-3xl font-bold text-primary">Collecte alimentaire</h1>
        <p>Vous êtes connecté : {{ account.login }}</p>
      </main>
    } @else {
      <fd-sign-in-page />
    }
  `,
})
export class App {
  protected readonly session = inject(CurrentSession);
}
