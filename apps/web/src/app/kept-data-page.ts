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
    <main class="mx-auto grid max-w-3xl gap-8 p-4 py-8 text-lg">
      <header class="grid gap-4">
        <h1 class="text-3xl font-bold text-primary">Les données conservées</h1>
        <p>
          Ce site sert à peser les dons d’une collecte alimentaire. Il ne demande le nom d’aucun
          bénévole.
        </p>
        <p class="font-bold">
          Quand le site vous demande une raison, n’écrivez le nom de personne.
        </p>
      </header>

      @for (data of kept; track data.title) {
        <section class="grid gap-3 border-t-2 border-base-300 pt-6">
          <h2 class="text-2xl font-bold">{{ data.title }}</h2>
          <dl class="grid gap-3">
            <div>
              <dt class="font-bold">Ce qui est gardé</dt>
              <dd>{{ data.what }}</dd>
            </div>
            <div>
              <dt class="font-bold">Pourquoi</dt>
              <dd>{{ data.why }}</dd>
            </div>
            <div>
              <dt class="font-bold">Combien de temps</dt>
              <dd>{{ data.howLong }}</dd>
            </div>
          </dl>
        </section>
      }

      <section class="grid gap-3 border-t-2 border-base-300 pt-6">
        <h2 class="text-2xl font-bold">Vos droits</h2>
        <p>
          Pour une question, ou pour voir, corriger ou effacer ce qui vous concerne, adressez-vous à
          l’association qui organise la collecte.
        </p>
      </section>

      <a class="btn btn-primary btn-xl justify-self-start" routerLink="/">Retour</a>
    </main>
  `,
})
export class KeptDataPage {
  protected readonly kept = KEPT;
}
