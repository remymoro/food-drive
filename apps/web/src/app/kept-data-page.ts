import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

interface KeptData {
  title: string;
  what: string;
  why: string;
  howLong: string;
}

/**
 * Anybody can read this before typing anything. It only says what the code does today:
 * a change of what is kept, or of how long, changes this page in the same commit.
 */
const KEPT: readonly KeptData[] = [
  {
    title: 'Le compte',
    what: 'L’identifiant, et une empreinte du mot de passe. Le mot de passe lui-même n’est jamais gardé.',
    why: 'Savoir qui a le droit d’entrer. Chaque centre partage un seul compte : les bénévoles n’en ont pas.',
    howLong: 'Tant que le compte existe. Un compte désactivé reste, car il a signé des pesées.',
  },
  {
    title: 'La connexion',
    what: 'Sur votre ordinateur, un cookie nécessaire au fonctionnement du site. Il n’y en a pas d’autre, et aucun suivi. Sur le serveur, une empreinte de ce cookie et le compte connecté.',
    why: 'Ne pas redemander le mot de passe à chaque page.',
    howLong:
      'La connexion dure 12 heures au plus, ou jusqu’à la déconnexion. Si elle se termine toute seule, sa trace reste sur le serveur jusqu’à la prochaine connexion de quelqu’un.',
  },
  {
    title: 'Les essais de connexion',
    what: 'L’adresse de l’ordinateur sur le réseau, et une empreinte de l’identifiant tapé.',
    why: 'Arrêter quelqu’un qui essaie beaucoup de mots de passe.',
    howLong: 'Ils comptent 15 minutes. Les essais plus anciens sont effacés à l’essai suivant.',
  },
  {
    title: 'Le journal de sécurité',
    what: 'Les connexions, les refus et les actions de l’administrateur, avec la date et l’adresse sur le réseau.',
    why: 'Comprendre ce qui s’est passé en cas de problème.',
    howLong:
      'Six mois. Les lignes plus anciennes sont effacées dès que le journal reçoit une nouvelle ligne.',
  },
  {
    title: 'Le lot en cours de pesée',
    what: 'Sur l’ordinateur qui pèse : le magasin, les produits et les poids du lot en cours et des passages validés en attente de confirmation.',
    why: 'Ne rien perdre si la page se ferme ou si l’ordinateur s’éteint.',
    howLong:
      'Le lot en cours reste jusqu’à sa validation ou au retrait de ses produits. Les passages validés restent sur cet ordinateur jusqu’à confirmation du serveur. Un passage refusé reste jusqu’à un nouvel envoi réussi, ou jusqu’à ce que le centre l’abandonne. La déconnexion ne les efface pas, mais un autre compte ne les voit pas sur le site.',
  },
  {
    title: 'La collecte',
    what: 'Les pesées, les réponses des magasins et les clôtures, avec la date et le compte qui les a saisies.',
    why: 'Connaître les résultats de la collecte et corriger une erreur.',
    howLong: 'D’une année à l’autre, sans date de fin pour l’instant.',
  },
];

@Component({
  selector: 'fd-kept-data-page',
  imports: [RouterLink],
  template: `
    <main class="min-h-dvh bg-base-200 px-4 py-8 sm:px-6">
      <div class="mx-auto grid max-w-3xl gap-6 text-lg">
        <header class="fd-card grid gap-4 p-6 sm:p-8">
          <div class="flex items-center gap-3">
            <span
              class="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary text-sm font-extrabold text-primary-content"
              aria-hidden="true"
            >
              FD
            </span>
            <h1 class="text-2xl font-extrabold text-primary sm:text-3xl">Les données conservées</h1>
          </div>
          <p class="text-base text-slate-700 sm:text-lg">
            Ce site sert à peser les dons d’une collecte alimentaire. Il ne demande le nom d’aucun
            bénévole.
          </p>
          <p class="rounded-lg border border-amber-300 bg-amber-50 p-3 text-base font-bold text-warning">
            Quand le site vous demande une raison, n’écrivez le nom de personne.
          </p>
        </header>

        @for (data of kept; track data.title) {
          <section class="fd-card grid gap-4 p-6">
            <h2 class="text-xl font-extrabold text-base-content sm:text-2xl">{{ data.title }}</h2>
            <dl class="grid gap-3 text-base sm:text-lg">
              <div>
                <dt class="font-bold text-base-content">Ce qui est gardé</dt>
                <dd class="text-slate-700">{{ data.what }}</dd>
              </div>
              <div>
                <dt class="font-bold text-base-content">Pourquoi</dt>
                <dd class="text-slate-700">{{ data.why }}</dd>
              </div>
              <div>
                <dt class="font-bold text-base-content">Combien de temps</dt>
                <dd class="text-slate-700">{{ data.howLong }}</dd>
              </div>
            </dl>
          </section>
        }

        <section class="fd-card grid gap-3 p-6">
          <h2 class="text-xl font-extrabold text-base-content sm:text-2xl">Vos droits</h2>
          <p class="text-base text-slate-700 sm:text-lg">
            Pour une question, ou pour voir, corriger ou effacer ce qui vous concerne,
            adressez-vous à l’association qui organise la collecte.
          </p>
        </section>

        <div>
          <a class="btn btn-primary fd-btn justify-self-start" routerLink="/">Retour</a>
        </div>
      </div>
    </main>
  `,
})
export class KeptDataPage {
  protected readonly kept = KEPT;
}
