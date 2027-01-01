import nx from '@nx/eslint-plugin';
import tseslint from 'typescript-eslint';

// ESLint checks two things here: who may import what, and who may read the time.
// The zone:* and context:* tags live in the project.json of each project.
// Every extension that can hold code, so that a renamed file cannot escape.
const CODE = '{ts,tsx,mts,cts,js,mjs,cjs}';
const CORE = [`libs/*/domain/**/*.${CODE}`, `libs/*/application/**/*.${CODE}`];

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
  { ignores: ['**/node_modules', '**/dist', '**/generated', '.nx', '.angular'] },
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
            {
              sourceTag: 'zone:application',
              onlyDependOnLibsWithTags: ['zone:domain', 'zone:application'],
            },
            {
              sourceTag: 'zone:infrastructure',
              onlyDependOnLibsWithTags: ['zone:domain', 'zone:application', 'zone:infrastructure'],
            },
            // The API puts everything together. Nothing depends on it.
            {
              sourceTag: 'zone:api',
              onlyDependOnLibsWithTags: ['zone:domain', 'zone:application', 'zone:infrastructure'],
            },
            { sourceTag: 'context:shared', onlyDependOnLibsWithTags: ['context:shared'] },
            {
              sourceTag: 'context:food-drive',
              onlyDependOnLibsWithTags: ['context:food-drive', 'context:shared'],
            },
            {
              sourceTag: 'context:identity',
              onlyDependOnLibsWithTags: ['context:identity', 'context:shared'],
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
        // import() and require() would slip past the rule above.
        { selector: 'ImportExpression', message: 'The core has no dynamic import.' },
        { selector: "CallExpression[callee.name='require']", message: 'The core has no require().' },
        { selector: "NewExpression[callee.name='Date'][arguments.length=0]", message: readsTheClock },
        { selector: "CallExpression[callee.name='Date']", message: readsTheClock },
        { selector: "MemberExpression[object.name='Date'][property.name='now']", message: readsTheClock },
        // Other ways to reach the same clock.
        { selector: "MemberExpression[object.name='Date'][property.value='now']", message: readsTheClock },
        { selector: "VariableDeclarator[init.name='Date']", message: readsTheClock },
        { selector: "Identifier[name='globalThis']", message: 'The core uses no global object.' },
        { selector: "Identifier[name='performance']", message: readsTheClock },
      ],
    },
  },
  {
    files: [`libs/*/infrastructure/**/*.${CODE}`],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [{ group: ['@nestjs/*'], message: 'Only the API knows NestJS.' }] },
      ],
    },
  },
  {
    files: CORE.map((pattern) => pattern.replace('*.{', '*.spec.{')),
    rules: { 'no-restricted-imports': onlyOurCode('vitest') },
  },
];
