import { describe, expect, it } from 'vitest';
import { GLOSSARY } from './glossary.js';

describe('glossary', () => {
  it.each([
    'recensement',
    'participation',
    'notification',
    'passage annulé',
    'saisie tardive',
    'famille',
    'transport',
  ])('defines « %s »', (french) => {
    expect(GLOSSARY.map((term) => term.french)).toContain(french);
  });

  it('gives each French word a single code name, and the reverse', () => {
    expect(new Set(GLOSSARY.map((term) => term.french)).size).toBe(GLOSSARY.length);
    expect(new Set(GLOSSARY.map((term) => term.code)).size).toBe(GLOSSARY.length);
  });

  it.each(GLOSSARY)('explains $code in a sentence, with a name usable in code', (term) => {
    expect(term.code).toMatch(/^[A-Za-z]+$/);
    expect(term.definition).toMatch(/^[A-Z].{15,}\.$/);
  });
});
