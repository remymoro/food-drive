import { Component } from '@angular/core';

@Component({
  selector: 'fd-server-unreachable-page',
  template: `
    <main class="grid min-h-dvh place-items-center bg-base-200 p-4 sm:p-6">
      <div class="fd-card grid w-full max-w-lg gap-6 p-6 text-lg sm:p-10">
        <div class="flex items-center gap-3">
          <span
            class="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-amber-100 text-xl font-extrabold text-warning"
            aria-hidden="true"
          >
            !
          </span>
          <h1 class="text-2xl font-extrabold text-primary sm:text-3xl">Le serveur ne répond pas</h1>
        </div>
        <p class="text-base text-slate-700 sm:text-lg">
          Vérifiez la connexion à Internet, puis réessayez.
        </p>
        <button class="btn btn-primary fd-btn min-h-[3.25rem] w-full text-lg" type="button" (click)="tryAgain()">
          Réessayer
        </button>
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
