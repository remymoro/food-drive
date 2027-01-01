import { Component, inject, signal } from '@angular/core';
import { form, FormField, FormRoot, required } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { CurrentSession } from './current-session.js';
import { explainRefusal, NOT_KEPT } from './explain-refusal.js';

@Component({
  selector: 'fd-sign-in-page',
  imports: [FormField, FormRoot, RouterLink],
  template: `
    <main class="grid min-h-dvh place-items-center bg-base-200 p-4">
      <form
        class="grid w-full max-w-lg gap-6 rounded-2xl bg-base-100 p-6 text-lg sm:p-10"
        [formRoot]="signInForm"
      >
        <header class="grid gap-2">
          <h1 class="text-3xl font-bold text-primary">Collecte alimentaire</h1>
          @if (session.isExpired()) {
            <p class="font-bold">
              Votre connexion est terminée : elle dure 12 heures au plus. Reconnectez-vous pour
              continuer.
            </p>
          } @else {
            <p>Pour commencer, connectez-vous.</p>
          }
        </header>

        <div class="grid gap-2">
          <label class="font-bold" for="login">Identifiant</label>
          <input
            id="login"
            class="input input-xl w-full border-base-content"
            autocomplete="username"
            autocapitalize="none"
            spellcheck="false"
            aria-describedby="login-problem"
            [attr.aria-invalid]="problemOf('login') !== ''"
            [formField]="signInForm.login"
          />
          <p id="login-problem" class="font-bold text-error">{{ problemOf('login') }}</p>
        </div>

        <div class="grid gap-2">
          <label class="font-bold" for="password">Mot de passe</label>
          <input
            id="password"
            class="input input-xl w-full border-base-content"
            type="password"
            autocomplete="current-password"
            aria-describedby="password-problem"
            [attr.aria-invalid]="problemOf('password') !== ''"
            [formField]="signInForm.password"
          />
          <p id="password-problem" class="font-bold text-error">{{ problemOf('password') }}</p>
        </div>

        <!-- Always there: a screen reader only announces what changes inside. -->
        <div role="alert">
          @if (refusal(); as message) {
            <p class="rounded-lg border-2 border-error p-4 font-bold text-error">{{ message }}</p>
          }
        </div>

        <button class="btn btn-primary btn-xl" type="submit">
          {{ signInForm().submitting() ? 'Connexion en cours…' : 'Se connecter' }}
        </button>

        <a class="link py-2" routerLink="/donnees-conservees">Quelles données sont conservées ?</a>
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
