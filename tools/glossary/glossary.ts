/** One word of the business: what people say in French, and its only name in the code. */
export interface Term {
  french: string;
  /** Classes in PascalCase, properties and actions in camelCase. */
  code: string;
  definition: string;
}

export const GLOSSARY: readonly Term[] = [
  // The food drive
  { french: 'collecte', code: 'FoodDrive', definition: 'The yearly campaign, from preparation to closing.' },
  { french: 'période', code: 'Period', definition: 'The first and last days of a food drive, both included.' },
  { french: 'jour', code: 'CalendarDay', definition: 'A day on the calendar, without a time.' },
  { french: 'centre', code: 'Center', definition: 'A local branch that runs its stores and its volunteers.' },
  { french: 'magasin', code: 'Store', definition: 'A shop attached to one center at a time. It may move to another center.' },
  { french: 'centre gestionnaire', code: 'managingCenter', definition: 'The center in charge of a store for one given food drive.' },

  // The directory
  { french: 'référentiel', code: 'Directory', definition: 'The centers, the stores and the products of today. A food drive keeps its own past.' },
  { french: 'fiche', code: 'EntryDetails', definition: 'What the directory says of a center or a store: its name, its address and its contacts.' },
  { french: 'doublon', code: 'duplicate', definition: 'The same name at the same address, whatever the capitals, the accents and the short words.' },

  // Before the start
  { french: 'recensement', code: 'StoreSurvey', definition: 'The time before the start when each center declares its stores.' },
  { french: 'participation', code: 'StoreParticipation', definition: 'One store in one food drive: its managing center and its answer, if any.' },
  { french: 'échange', code: 'reassignment', definition: 'Another center takes care of a store, for one food drive only.' },
  { french: 'transfert', code: 'transfer', definition: 'A store moves to another center for good, in the directory.' },
  { french: 'validation de la liste', code: 'StoreListValidation', definition: 'Says, once, that every store of a center has answered. Only the administrator changes the list afterwards.' },
  { french: 'relance', code: 'RemindCenter', definition: 'The administrator asks a center for its list, again only once the last reminder is read.' },
  { french: 'correction', code: 'correction', definition: 'The administrator replaces the answer a center gave for a store.' },
  { french: 'raison', code: 'Reason', definition: 'Why an administrator did something unusual.' },
  { french: 'ajout pendant la collecte', code: 'AddStoreDuringFoodDrive', definition: 'The administrator brings a store in after the start, with a reason.' },
  { french: 'retrait pendant la collecte', code: 'RemoveStoreDuringFoodDrive', definition: 'The administrator takes out a store that has no weighing, with a reason.' },
  { french: 'magasin retiré', code: 'StoreRemoved', definition: 'The domain event that says a store left the food drive.' },
  { french: 'collecte démarrée', code: 'FoodDriveStarted', definition: 'The domain event that says a food drive has just started.' },
  { french: 'signature', code: 'Signature', definition: 'Who did something, and when.' },
  { french: 'actions possibles', code: 'PossibleActions', definition: 'What somebody may do right now, for the buttons of a screen. Each action is checked again when it arrives.' },
  { french: 'notification', code: 'Notification', definition: 'A message shown inside the application. Never an e-mail in version 1.' },

  // Weighing and closing
  { french: 'poids', code: 'Weight', definition: 'What one line weighs, rounded up to the next kilogram.' },
  { french: 'ligne de pesée', code: 'WeighingLine', definition: 'One product and its weight, inside a weighing, with the code and the family of that day.' },
  { french: 'passage', code: 'Weighing', definition: 'One delivery weighed for one store, with its lines. Also called "pesée".' },
  { french: 'lot en cours', code: 'Basket', definition: 'What a center has weighed for a store and not recorded yet. It stays on that computer.' },
  { french: 'file des pesées', code: 'WeighingQueue', definition: 'Validated passages kept on the weighing computer until the server confirms them.' },
  { french: 'lot refusé', code: 'RefusedWeighing', definition: 'A validated passage that the server refused. It stays on the weighing computer until it is sent again or abandoned.' },
  { french: 'abandon', code: 'abandon', definition: 'A center gives up a refused lot, once the server said what it has. Nothing was recorded, so nothing is cancelled.' },
  { french: 'passage annulé', code: 'CancelWeighing', definition: 'A weighing cancelled with a reason: still visible, no longer counted.' },
  { french: 'saisie tardive', code: 'LateEntry', definition: 'A weighing that arrives after the end. The center must be reopened first.' },
  { french: 'avancement d’un centre', code: 'CenterProgress', definition: 'Where a center stands in the entries of one food drive.' },
  { french: 'centre terminé', code: 'CenterCompleted', definition: 'The domain event that says a center is done with its entries.' },
  { french: 'centre rouvert', code: 'CenterReopened', definition: 'The domain event that says a center may weigh again.' },
  { french: 'approbation de la clôture', code: 'ApproveClosure', definition: 'The administrator closes the food drive.' },
  { french: 'demande de clôture', code: 'closureRequested', definition: 'Every center is done; the administrator has to approve the closure.' },
  { french: 'réouverture de la collecte', code: 'ReopenFoodDrive', definition: 'The administrator puts a finished food drive in correction, with a reason.' },
  { french: 'collecte en correction', code: 'correcting', definition: 'A food drive reopened after its closure: its results are provisional until the next one.' },
  { french: 'réouverture', code: 'reopening', definition: 'An administrator lets a center weigh again once its entries are closed, with a reason.' },

  // Accounts
  { french: 'compte', code: 'Account', definition: 'Who may sign in: an administrator in person, or one shared account for each center.' },
  { french: 'rôle', code: 'Role', definition: 'What an account is for: the administrator, or one center.' },
  { french: 'identifiant', code: 'Login', definition: 'The name typed to sign in.' },
  { french: 'mot de passe', code: 'Password', definition: 'At least 12 characters. It is never kept, not even in a log.' },
  { french: 'connexion', code: 'SignIn', definition: 'Proving with a login and a password that an account is yours.' },
  { french: 'session', code: 'Session', definition: 'An account that stays signed in on one browser, for 12 hours.' },
  { french: 'jeton', code: 'token', definition: 'The secret that the browser sends back to prove its session. Only its hash is kept.' },
  { french: 'journal de sécurité', code: 'SecurityLog', definition: 'Sign-ins, refusals and what the administrator asked for. Kept for six months, without any password.' },
  { french: 'essai de connexion', code: 'SignInAttempt', definition: 'Counted for 15 minutes, by login and by place, then forgotten.' },
  { french: 'empreinte', code: 'passwordHash', definition: 'What is kept of a password: enough to check it, not to find it again.' },

  // Products
  { french: 'produit', code: 'Product', definition: 'What is weighed: a name, its code of today and its family. Never a brand.' },
  { french: 'code produit', code: 'ProductCode', definition: 'What the bar code of a product holds: signs without accents, no space inside. Capitals and spaces around do not count.' },
  { french: 'catalogue de la collecte', code: 'FoodDriveCatalog', definition: 'The products of one food drive, with their code and their family, frozen at its start for ever.' },
  { french: 'famille', code: 'ProductFamily', definition: 'The main group of a product. A weighing keeps the one of that day.' },
  { french: 'sous-famille', code: 'productName', definition: 'The name of a product: each product is a subfamily of its own.' },

  // People and schedules
  { french: 'bénévole', code: 'Volunteer', definition: 'A person registered in a center, at any time of the year.' },
  { french: 'créneau', code: 'Shift', definition: 'A time slot given to a volunteer.' },
  { french: 'transport', code: 'TransportShift', definition: 'A driving shift. The shift has this type, not the person.' },
];
