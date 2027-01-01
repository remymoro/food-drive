import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CurrentSession, SpaceHeader } from '@food-drive/identity-web';

@Component({
  selector: 'fd-center-space',
  imports: [SpaceHeader, RouterLink],
  template: `
    <fd-space-header />
    <main id="main-content" class="mx-auto grid max-w-5xl gap-6 p-4 sm:p-6 lg:p-8">
      <header class="grid gap-1">
        <h1 class="text-3xl font-extrabold tracking-tight text-primary">Mon centre</h1>
        <p class="text-base text-slate-700">
          Espace de saisie et de suivi de votre centre.
        </p>
      </header>
      <section class="fd-card grid gap-4 p-6">
        <h2 class="text-xl font-extrabold text-base-content">Session du centre</h2>
        <p class="text-base text-slate-700">
          Compte actif : <strong class="text-base-content">{{ session.account()?.login }}</strong>
        </p>
        <div>
          <a
            class="link inline-flex min-h-[2.75rem] items-center font-semibold text-primary"
            routerLink="/donnees-conservees"
          >
            Quelles données sont conservées ?
          </a>
        </div>
      </section>
    </main>
  `,
})
export class CenterSpace {
  protected readonly session = inject(CurrentSession);
}
