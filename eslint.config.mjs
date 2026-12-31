import nx from '@nx/eslint-plugin';
import tseslint from 'typescript-eslint';

// ESLint checks one thing here: who may import what.
// The zone:* and context:* tags live in the project.json of each project.
// Every extension that can hold code, so that a renamed file cannot escape.
const CODE = '{ts,tsx,mts,cts,js,mjs,cjs}';
const DOMAIN = `libs/*/domain/**/*.${CODE}`;

/** Forbids every import except relative files, our own libraries and `extra`. */
const onlyOurCode = (...extra) => [
  'error',
  {
    patterns: [
      {
        regex: `^(?!\\.{1,2}/|@food-drive/${extra.map((name) => `|${name}$`).join('')})`,
        message: 'The domain uses no framework, no package and no Node module. Go through a port.',
      },
    ],
  },
];

export default [
  { ignores: ['**/node_modules', '**/dist', '.nx'] },
  {
    files: [`**/*.${CODE}`],
    languageOptions: { parser: tseslint.parser },
    plugins: { '@nx': nx },
    rules: {
      '@nx/enforce-module-boundaries': [
        'error',
        {
          allow: [],
          depConstraints: [
            { sourceTag: 'zone:domain', onlyDependOnLibsWithTags: ['zone:domain'] },
          ],
        },
      ],
    },
  },
  {
    files: [DOMAIN],
    rules: {
      'no-restricted-imports': onlyOurCode(),
      // import() would slip past the rule above.
      'no-restricted-syntax': [
        'error',
        { selector: 'ImportExpression', message: 'The domain has no dynamic import.' },
      ],
    },
  },
  {
    files: [`libs/*/domain/**/*.spec.${CODE}`],
    rules: { 'no-restricted-imports': onlyOurCode('vitest') },
  },
];
