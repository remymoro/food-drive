import nx from '@nx/eslint-plugin';
import tseslint from 'typescript-eslint';

// ESLint checks two things here: who may import what, and who may read the time.
// The zone:* and context:* tags live in the project.json of each project.
const CORE = ['libs/*/domain/**/*.ts', 'libs/*/application/**/*.ts'];

/** Forbids every import except relative files, our own libraries and `extra`. */
const onlyOurCode = (...extra) => [
  'error',
  {
    patterns: [
      {
        regex: `^(?!\\.{1,2}/|@food-drive/${extra.map((name) => `|${name}$`).join('')})`,
        message: 'The core uses no framework, no package and no Node module. Go through a port.',
      },
    ],
  },
];

const readsTheClock = 'The core never reads the computer clock. Use the Clock port.';

export default [
  { ignores: ['**/node_modules', '**/dist', '.nx'] },
  {
    files: ['**/*.ts', '**/*.mts'],
    languageOptions: { parser: tseslint.parser },
    plugins: { '@nx': nx },
    rules: {
      '@nx/enforce-module-boundaries': [
        'error',
        {
          allow: [],
          depConstraints: [
            { sourceTag: 'zone:domain', onlyDependOnLibsWithTags: ['zone:domain'] },
            {
              sourceTag: 'zone:application',
              onlyDependOnLibsWithTags: ['zone:domain', 'zone:application'],
            },
            { sourceTag: 'context:shared', onlyDependOnLibsWithTags: ['context:shared'] },
            {
              sourceTag: 'context:food-drive',
              onlyDependOnLibsWithTags: ['context:food-drive', 'context:shared'],
            },
          ],
        },
      ],
    },
  },
  {
    files: CORE,
    rules: {
      'no-restricted-imports': onlyOurCode(),
      'no-restricted-syntax': [
        'error',
        // import() would slip past the rule above.
        { selector: 'ImportExpression', message: 'The core has no dynamic import.' },
        { selector: "NewExpression[callee.name='Date'][arguments.length=0]", message: readsTheClock },
        { selector: "CallExpression[callee.name='Date']", message: readsTheClock },
        { selector: "MemberExpression[object.name='Date'][property.name='now']", message: readsTheClock },
      ],
    },
  },
  {
    files: CORE.map((pattern) => pattern.replace('*.ts', '*.spec.ts')),
    rules: { 'no-restricted-imports': onlyOurCode('vitest') },
  },
];
