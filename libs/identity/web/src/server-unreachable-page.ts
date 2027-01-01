import { Component } from '@angular/core';

@Component({
  selector: 'fd-server-unreachable-page',
  template: `
    <main class="grid min-h-dvh place-items-center bg-base-200 p-4">
      <div class="grid w-full max-w-lg gap-6 rounded-2xl bg-base-100 p-6 text-lg sm:p-10">
        <h1 class="text-3xl font-bold text-primary">Le serveur ne répond pas</h1>
        <p>Vérifiez la connexion à Internet, puis réessayez.</p>
        <button class="btn btn-primary btn-xl" type="button" (click)="tryAgain()">Réessayer</button>
      </div>
    </main>
  `,
})
export class ServerUnreachablePage {
  /** The address did not change: the page that was asked opens again. */
  protected tryAgain(): void {
    location.reload();
  }
}
