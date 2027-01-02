import nx from '@nx/eslint-plugin';
import tseslint from 'typescript-eslint';

// ESLint checks two things here: who may import what, and who may read the time.
// The zone:* and context:* tags live in the project.json of each project.
// Every extension that can hold code, so that a renamed file cannot escape.
const CODE = '{ts,tsx,mts,cts,js,mjs,cjs}';
const CORE = [`libs/*/domain/**/*.${CODE}`, `libs/*/application/**/*.${CODE}`];

/** Forbids every import except relative files, our own libraries and these packages. */
const onlyOurCodeAnd = (packages, message) => [
  'error',
  {
    patterns: [
      {
        regex: `^(?!\\.{1,2}/|@food-drive/${packages.map((name) => `|${name}(/|$)`).join('')})`,
        message,
      },
    ],
  },
];

const inTests = (files) => files.map((pattern) => pattern.replace('*.{', '*.spec.{'));

const CORE_MESSAGE =
  'The core uses no framework, no package and no Node module. Go through a port.';
const CONTRACT = [`libs/*/contract/**/*.${CODE}`];
const CONTRACT_MESSAGE = 'A contract only describes data: Zod and other contracts, nothing else.';
const WEB = [`apps/web/src/**/*.${CODE}`, `libs/*/web/src/**/*.${CODE}`];
const WEB_PACKAGES = ['@angular', 'rxjs'];
const WEB_MESSAGE = 'The website runs in a browser: Angular and our own web code only.';

const NO_NESTJS = { group: ['@nestjs/*'], message: 'Only the API knows NestJS.' };
const NO_ANGULAR = { group: ['@angular/*'], message: 'Only the website knows Angular.' };

const NO_REQUIRE = {
  selector: "CallExpression[callee.name='require']",
  message: 'There is no require() here. Use import.',
};
const NO_DYNAMIC_IMPORT = {
  selector: 'ImportExpression',
  message: 'There is no dynamic import here.',
};
/** \x2F is a slash, which a selector cannot hold as it is. */
const ONLY_LAZY_SCREENS = {
  selector: 'ImportExpression:not([source.value=/^[.]{1,2}\\x2F/])',
  message: 'A dynamic import only downloads a screen of the same project, by its relative path.',
};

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
            // What the API answers, written once for the API and for the website.
            { sourceTag: 'zone:contract', onlyDependOnLibsWithTags: ['zone:contract'] },
            // The API puts everything together. Nothing depends on it.
            {
              sourceTag: 'zone:api',
              onlyDependOnLibsWithTags: [
                'zone:domain',
                'zone:application',
                'zone:infrastructure',
                'zone:contract',
              ],
            },
            // The website only knows the API through the network, and through the contract.
            { sourceTag: 'zone:web', onlyDependOnLibsWithTags: ['zone:web', 'zone:contract'] },
            { sourceTag: 'zone:web-app', onlyDependOnLibsWithTags: ['zone:web', 'zone:contract'] },
            // The browser tests prepare a database, then only use the website.
            {
              sourceTag: 'zone:web-e2e',
              onlyDependOnLibsWithTags: ['zone:application', 'zone:infrastructure'],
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
            {
              sourceTag: 'context:directory',
              onlyDependOnLibsWithTags: ['context:directory', 'context:shared'],
            },
          ],
        },
      ],
    },
  },
  {
    files: CORE,
    rules: {
      'no-restricted-imports': onlyOurCodeAnd([], CORE_MESSAGE),
      'no-restricted-syntax': [
        'error',
        // import() and require() would slip past the rule above.
        NO_DYNAMIC_IMPORT,
        NO_REQUIRE,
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
    rules: { 'no-restricted-imports': ['error', { patterns: [NO_NESTJS, NO_ANGULAR] }] },
  },
  {
    files: [`apps/api/**/*.${CODE}`],
    rules: { 'no-restricted-imports': ['error', { patterns: [NO_ANGULAR] }] },
  },
  {
    files: CONTRACT,
    rules: {
      'no-restricted-imports': onlyOurCodeAnd(['zod'], CONTRACT_MESSAGE),
      'no-restricted-syntax': ['error', NO_DYNAMIC_IMPORT, NO_REQUIRE],
    },
  },
  {
    files: WEB,
    rules: {
      'no-restricted-imports': onlyOurCodeAnd(WEB_PACKAGES, WEB_MESSAGE),
      'no-restricted-syntax': ['error', ONLY_LAZY_SCREENS, NO_REQUIRE],
    },
  },
  {
    files: inTests(CORE),
    rules: { 'no-restricted-imports': onlyOurCodeAnd(['vitest'], CORE_MESSAGE) },
  },
  {
    files: inTests(CONTRACT),
    rules: { 'no-restricted-imports': onlyOurCodeAnd(['zod', 'vitest'], CONTRACT_MESSAGE) },
  },
  {
    files: inTests(WEB),
    rules: { 'no-restricted-imports': onlyOurCodeAnd([...WEB_PACKAGES, 'vitest'], WEB_MESSAGE) },
  },
];
