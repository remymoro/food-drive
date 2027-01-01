import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { CurrentSession } from './current-session.js';

/** At the top of every space: who is signed in, and the way out. */
@Component({
  selector: 'fd-space-header',
  imports: [RouterLink],
  template: `
    <header class="bg-primary text-lg text-primary-content">
      <div class="flex flex-wrap items-center justify-between gap-4 p-4">
        <p>Connecté : <strong>{{ session.account()?.login }}</strong></p>
        <div class="flex flex-wrap items-center gap-6">
          <a class="link py-2" routerLink="/donnees-conservees">Données conservées</a>
          <button
            class="btn btn-lg border-primary-content bg-transparent text-primary-content"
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
        <p class="border-b-2 border-error p-4 text-lg font-bold text-error">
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
