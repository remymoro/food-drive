import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CurrentSession } from './current-session.js';

/** At the top of every space: who is signed in, and the way out. */
@Component({
  selector: 'fd-space-header',
  imports: [RouterLink],
  template: `
    <a
      class="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-3 focus:font-bold focus:text-primary-content"
      href="#main-content"
    >
      Aller au contenu principal
    </a>
    <header class="border-b border-base-300 bg-base-100 text-base text-base-content">
      <div class="grid w-full grid-cols-2 items-center gap-x-2 gap-y-2 px-3 py-2 sm:flex sm:flex-wrap sm:justify-between sm:gap-4 sm:px-6 sm:py-3">
        <div class="flex min-w-0 items-center gap-2 sm:gap-3">
          <span
            class="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary text-sm font-extrabold text-primary-content"
            aria-hidden="true"
          >
            FD
          </span>
          <div class="flex min-w-0 flex-wrap items-baseline gap-x-2">
            <span class="whitespace-nowrap text-lg font-extrabold text-primary">Food Drive</span>
            <span class="hidden text-sm font-medium text-slate-700 sm:inline">
              · Collecte alimentaire
            </span>
          </div>
        </div>
        <div class="contents sm:flex sm:flex-wrap sm:items-center sm:gap-5">
          <p class="min-w-0 truncate rounded-full bg-base-200 px-2 py-1.5 text-base text-base-content sm:px-3" [attr.title]="session.account()?.login">
            Connecté : <strong>{{ session.account()?.login }}</strong>
          </p>
          <a
            class="link inline-flex min-h-[3rem] items-center whitespace-nowrap font-semibold text-primary sm:px-2"
            routerLink="/donnees-conservees"
          >
            Données conservées
          </a>
          <button
            class="btn min-h-12 min-w-0 px-2 text-base font-bold whitespace-normal border-slate-300 bg-base-100 text-primary hover:border-primary hover:bg-base-200 sm:px-5"
            type="button"
            [attr.aria-disabled]="isLeaving()"
            (click)="signOut()"
          >
            {{ isLeaving() ? 'Déconnexion en cours…' : 'Se déconnecter' }}
          </button>
        </div>
      </div>
    </header>
    <div role="alert">
      @if (hasFailed()) {
        <p class="fd-alert-error mx-4 mt-3 px-4 text-base sm:mx-6">
          Vous êtes encore connecté : le serveur ne répond pas. Réessayez avant de quitter cet
          ordinateur.
        </p>
      }
    </div>
  `,
})
export class SpaceHeader {
  protected readonly session = inject(CurrentSession);
  protected readonly hasFailed = signal(false);
  /** The button keeps the focus meanwhile: a disabled one would lose it. */
  protected readonly isLeaving = signal(false);
  private readonly router = inject(Router);

  protected async signOut(): Promise<void> {
    if (this.isLeaving()) {
      return;
    }
    this.isLeaving.set(true);
    this.hasFailed.set(false);
    try {
      await this.session.signOut();
    } catch {
      this.hasFailed.set(true);
      this.isLeaving.set(false);
      return;
    }
    await this.router.navigateByUrl('/connexion', { replaceUrl: true });
  }
}
