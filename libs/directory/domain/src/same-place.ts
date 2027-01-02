import type { AddressFields } from './address.js';

/** How people shorten the kind of a street. */
const IN_FULL: Record<string, string> = {
  ALL: 'ALLEE',
  AV: 'AVENUE',
  AVE: 'AVENUE',
  BD: 'BOULEVARD',
  BLVD: 'BOULEVARD',
  CHE: 'CHEMIN',
  CRS: 'COURS',
  ESP: 'ESPLANADE',
  FG: 'FAUBOURG',
  HAM: 'HAMEAU',
  IMP: 'IMPASSE',
  LOT: 'LOTISSEMENT',
  PASS: 'PASSAGE',
  PL: 'PLACE',
  RES: 'RESIDENCE',
  RESID: 'RESIDENCE',
  RTE: 'ROUTE',
  SQ: 'SQUARE',
  VLA: 'VILLA',
};

/** In a name, a street or a city. */
const SAINTS: Record<string, string> = { ST: 'SAINT', STE: 'SAINTE' };

/** Capitals, accents, spaces, hyphens and other signs do not count. */
function wordsOf(text: string): string[] {
  const plain = text.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase();
  return (plain.match(/[\p{L}\p{N}]+/gu) ?? []).map((word) => SAINTS[word] ?? word);
}

/** The same text for two entries that only differ by the way they were typed. */
export function placeKey(name: string, { street, postalCode, city }: AddressFields): string {
  const inFull = wordsOf(street).map((word) => IN_FULL[word] ?? word);
  return [wordsOf(name), inFull, wordsOf(postalCode), wordsOf(city)]
    .map((words) => words.join(''))
    .join('|');
}
