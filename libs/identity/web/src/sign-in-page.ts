import { Component, inject, signal } from '@angular/core';
import { form, FormField, FormRoot, required } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { CurrentSession } from './current-session.js';
import { explainRefusal, NOT_KEPT } from './explain-refusal.js';

@Component({
  selector: 'fd-sign-in-page',
  imports: [FormField, FormRoot, RouterLink],
  template: `
    <main class="grid min-h-dvh place-items-center bg-base-200 p-4 sm:p-6">
      <form
        class="fd-card grid w-full max-w-lg gap-6 p-6 text-lg sm:p-10"
        [formRoot]="signInForm"
      >
        <header class="grid gap-3 border-b border-base-300 pb-5">
          <div class="flex items-center gap-3">
            <span
              class="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-primary text-base font-extrabold text-primary-content"
              aria-hidden="true"
            >
              FD
            </span>
            <h1 class="text-3xl font-extrabold tracking-tight text-primary">Collecte alimentaire</h1>
          </div>
          @if (session.isExpired()) {
            <p class="rounded-lg border border-warning/40 bg-amber-50 p-3 text-base font-bold text-warning">
              Votre connexion est terminée : elle dure 12 heures au plus. Reconnectez-vous pour
              continuer.
            </p>
          } @else {
            <p class="text-base text-slate-700">Pour commencer, connectez-vous.</p>
          }
        </header>

        <div class="grid gap-2">
          <label class="text-base font-bold" for="login">Identifiant</label>
          <input
            id="login"
            class="input fd-input w-full border-2 border-slate-400 bg-base-100 px-4"
            autocomplete="username"
            autocapitalize="none"
            spellcheck="false"
            aria-describedby="login-problem"
            [attr.aria-invalid]="problemOf('login') !== ''"
            [formField]="signInForm.login"
          />
          <p id="login-problem" class="text-base font-bold text-error">{{ problemOf('login') }}</p>
        </div>

        <div class="grid gap-2">
          <label class="text-base font-bold" for="password">Mot de passe</label>
          <input
            id="password"
            class="input fd-input w-full border-2 border-slate-400 bg-base-100 px-4"
            type="password"
            autocomplete="current-password"
            aria-describedby="password-problem"
            [attr.aria-invalid]="problemOf('password') !== ''"
            [formField]="signInForm.password"
          />
          <p id="password-problem" class="text-base font-bold text-error">{{ problemOf('password') }}</p>
        </div>

        <!-- Always there: a screen reader only announces what changes inside. -->
        <div role="alert">
          @if (refusal(); as message) {
            <p class="fd-alert-error flex items-start gap-2 text-base">
              <span aria-hidden="true">!</span>
              <span>{{ message }}</span>
            </p>
          }
        </div>

        <button class="btn btn-primary fd-btn min-h-[3.25rem] w-full text-lg" type="submit">
          {{ signInForm().submitting() ? 'Connexion en cours…' : 'Se connecter' }}
        </button>

        <div class="border-t border-base-300 pt-4 text-center">
          <a
            class="link inline-flex min-h-[2.75rem] items-center px-2 text-base font-semibold text-primary"
            routerLink="/donnees-conservees"
          >
            Quelles données sont conservées ?
          </a>
        </div>
      </form>
    </main>
  `,
})
export class SignInPage {
  protected readonly session = inject(CurrentSession);
  private readonly router = inject(Router);

  protected readonly refusal = signal('');
  protected readonly signInForm = form(
    signal({ login: '', password: '' }),
    (path) => {
      required(path.login, { message: 'Écrivez votre identifiant.' });
      required(path.password, { message: 'Écrivez votre mot de passe.' });
    },
    {
      submission: {
        action: () => this.signIn(),
        onInvalid: () => this.signInForm().errorSummary()[0]?.fieldTree().focusBoundControl(),
      },
    },
  );

  protected problemOf(name: 'login' | 'password'): string {
    const field = this.signInForm[name]();
    return (field.touched() && field.errors()[0]?.message) || '';
  }

  private async signIn(): Promise<void> {
    this.refusal.set('');
    const { login, password } = this.signInForm().value();
    try {
      await this.session.signIn(login, password);
    } catch (error) {
      this.refusal.set(explainRefusal(error));
      const field = this.signInForm.password();
      field.reset('');
      field.focusBoundControl();
      return;
    }
    // The guards read the session and choose the space. Going back must not lead here.
    await this.router.navigateByUrl('/', { replaceUrl: true });
    if (this.session.account() === undefined) {
      this.refusal.set(NOT_KEPT);
    }
  }
}
