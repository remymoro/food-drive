import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const eslint = new ESLint();

/** Lints a piece of code as if it were saved at this path. */
async function brokenRules(filePath: string, code: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath });
  return result.messages.map((message) => message.ruleId ?? message.message);
}

describe.each(['domain', 'application'])('the %s zone uses only our own code', (zone) => {
  const RULE = `libs/shared/${zone}/src/rule.ts`;
  const SPEC = `libs/shared/${zone}/src/rule.spec.ts`;

  it.each(['@nestjs/common', '@prisma/client', 'node:fs', 'crypto', 'vitest'])(
    'refuses to import %s',
    async (source) => {
      expect(await brokenRules(RULE, `import * as x from '${source}';`)).toEqual([
        'no-restricted-imports',
      ]);
    },
  );

  it.each(['ts', 'tsx', 'mts', 'cts', 'js', 'mjs', 'cjs'])(
    'also refuses a Node module in a .%s file',
    async (extension) => {
      const file = `libs/shared/${zone}/src/rule.${extension}`;
      expect(await brokenRules(file, `import * as x from 'node:fs';`)).toEqual([
        'no-restricted-imports',
      ]);
    },
  );

  it('refuses a dynamic import', async () => {
    expect(await brokenRules(RULE, `await import('@nestjs/common');`)).toEqual([
      'no-restricted-syntax',
    ]);
  });

  it('refuses require(), in both its forms', async () => {
    const commonJs = `libs/shared/${zone}/src/rule.cjs`;
    const typed = `libs/shared/${zone}/src/rule.cts`;

    expect(await brokenRules(commonJs, `const fs = require('node:fs');`)).toEqual([
      'no-restricted-syntax',
    ]);
    expect(await brokenRules(typed, `import fs = require('node:fs');`)).toEqual([
      'no-restricted-imports',
    ]);
  });

  it('accepts a neighbouring file', async () => {
    expect(await brokenRules(RULE, `export * from './index.js';`)).toEqual([]);
  });

  it('accepts vitest in a test, but still no framework', async () => {
    expect(await brokenRules(SPEC, `import { it } from 'vitest';`)).toEqual([]);
    expect(await brokenRules(SPEC, `import { Test } from '@nestjs/testing';`)).toEqual([
      'no-restricted-imports',
    ]);
  });

  it.each([
    'new Date()',
    'Date()',
    'Date.now()',
    "Date['now']()",
    'globalThis.Date.now()',
    'new globalThis.Date()',
    'performance.now()',
  ])(
    'refuses to read the computer clock with %s, even in a test',
    async (reading) => {
      const code = `export const x = ${reading};`;
      expect(await brokenRules(RULE, code)).toEqual(['no-restricted-syntax']);
      expect(await brokenRules(SPEC, code)).toEqual(['no-restricted-syntax']);
    },
  );

  it.each(['const { now } = Date;', 'const Clock = Date;'])(
    'refuses to rename the computer clock with %s',
    async (code) => {
      expect(await brokenRules(RULE, code)).toEqual(['no-restricted-syntax']);
    },
  );

  it('accepts an instant that is given', async () => {
    expect(await brokenRules(RULE, `export const copy = (d: Date) => new Date(d);`)).toEqual([]);
  });
});

describe('dependencies between projects go one way', () => {
  it('lets the application use the domain', async () => {
    expect(
      await brokenRules(
        'libs/shared/application/src/x.ts',
        `export * from '@food-drive/shared-domain';`,
      ),
    ).toEqual([]);
  });

  it('forbids the domain to use the application', async () => {
    expect(
      await brokenRules(
        'libs/shared/domain/src/x.ts',
        `export * from '@food-drive/shared-application';`,
      ),
    ).toEqual(['@nx/enforce-module-boundaries']);
  });

  it.each(['domain', 'application', 'infrastructure'])('lets the API use the %s', async (zone) => {
    expect(
      await brokenRules('apps/api/src/x.ts', `export * from '@food-drive/food-drive-${zone}';`),
    ).toEqual([]);
  });

  it.each(['domain', 'application', 'infrastructure'])(
    'forbids the %s to use the API',
    async (zone) => {
      expect(
        await brokenRules(
          `libs/food-drive/${zone}/src/x.ts`,
          `export * from '../../../../apps/api/src/settings.js';`,
        ),
      ).toEqual(['@nx/enforce-module-boundaries']);
    },
  );

  it('keeps NestJS in the API', async () => {
    const code = `import { Module } from '@nestjs/common';`;
    expect(await brokenRules('apps/api/src/x.ts', code)).toEqual([]);
    expect(await brokenRules('libs/food-drive/infrastructure/src/x.ts', code)).toEqual([
      'no-restricted-imports',
    ]);
  });

  it.each(['domain', 'application'])('forbids the %s to use the infrastructure', async (zone) => {
    expect(
      await brokenRules(
        `libs/shared/${zone}/src/x.ts`,
        `export * from '@food-drive/shared-infrastructure';`,
      ),
    ).toEqual(['@nx/enforce-module-boundaries']);
  });

  it('forbids the shared code to know the food drive', async () => {
    expect(
      await brokenRules(
        'libs/shared/application/src/x.ts',
        `export * from '@food-drive/food-drive-domain';`,
      ),
    ).toEqual(['@nx/enforce-module-boundaries']);
  });

  it.each([
    ['food-drive', 'identity'],
    ['identity', 'food-drive'],
    ['directory', 'food-drive'],
    ['directory', 'identity'],
    ['food-drive', 'directory'],
    ['identity', 'directory'],
  ])('keeps %s apart from %s', async (context, other) => {
    const code = `export * from '@food-drive/${other}-domain';`;
    for (const zone of ['domain', 'application', 'infrastructure']) {
      expect(await brokenRules(`libs/${context}/${zone}/src/x.ts`, code)).toEqual([
        '@nx/enforce-module-boundaries',
      ]);
    }
  });
});

describe.each([
  ['apps/web/src/app', '../../../api'],
  ['libs/identity/web/src', '../../../../apps/api'],
])('%s only talks to the API over the network', (folder, api) => {
  const PAGE = `${folder}/x.ts`;
  const SPEC = `${folder}/x.spec.ts`;

  it.each(['domain', 'application', 'infrastructure'])('cannot use the %s', async (zone) => {
    expect(await brokenRules(PAGE, `export * from '@food-drive/identity-${zone}';`)).toEqual([
      '@nx/enforce-module-boundaries',
    ]);
  });

  it('cannot use the API, even by its path', async () => {
    expect(await brokenRules(PAGE, `export * from '${api}/src/settings.js';`)).toEqual([
      '@nx/enforce-module-boundaries',
    ]);
  });

  it.each(['@nestjs/common', '@prisma/client', 'pg', 'node:fs', 'crypto', 'vitest'])(
    'refuses the package %s',
    async (source) => {
      expect(await brokenRules(PAGE, `import * as x from '${source}';`)).toEqual([
        'no-restricted-imports',
      ]);
    },
  );

  it.each(['@angular/core', '@angular/core/testing', 'rxjs', './neighbour.js'])(
    'accepts %s',
    async (source) => {
      expect(await brokenRules(PAGE, `import * as x from '${source}';`)).toEqual([]);
    },
  );

  it.each([
    `await import('node:fs');`,
    `await import('@nestjs/common');`,
    'await import(`node:fs`);',
    `const name = 'node:fs'; await import(name);`,
    `const fs = require('node:fs');`,
  ])('has no way around with %s', async (code) => {
    expect(await brokenRules(PAGE, code)).toEqual(['no-restricted-syntax']);
    expect(await brokenRules(SPEC, code)).toEqual(['no-restricted-syntax']);
  });

  it('only downloads later a screen of its own', async () => {
    expect(await brokenRules(PAGE, `await import('./screen.js');`)).toEqual([]);
    expect(await brokenRules(PAGE, `await import('${api}/src/settings.js');`)).toEqual([
      '@nx/enforce-module-boundaries',
    ]);
  });

  it('accepts vitest in a test, but still no Node module', async () => {
    expect(await brokenRules(SPEC, `import { it } from 'vitest';`)).toEqual([]);
    expect(await brokenRules(SPEC, `import * as x from 'node:fs';`)).toEqual([
      'no-restricted-imports',
    ]);
  });
});

it.each(['apps/api/src/x.ts', 'libs/food-drive/infrastructure/src/x.ts'])(
  'keeps Angular out of %s',
  async (file) => {
    expect(await brokenRules(file, `import { Component } from '@angular/core';`)).toEqual([
      'no-restricted-imports',
    ]);
  },
);

describe('a contract is shared by the API and the website, and knows neither', () => {
  const CONTRACT = 'libs/identity/contract/src/x.ts';
  const USES_IT = `export * from '@food-drive/identity-contract';`;

  it.each(['apps/api/src/x.ts', 'apps/web/src/app/x.ts', 'libs/identity/web/src/x.ts'])(
    'can be used by %s',
    async (file) => {
      expect(await brokenRules(file, USES_IT)).toEqual([]);
    },
  );

  it.each(['domain', 'application', 'infrastructure'])('cannot be used by the %s', async (zone) => {
    expect(await brokenRules(`libs/identity/${zone}/src/x.ts`, USES_IT)).toEqual([
      '@nx/enforce-module-boundaries',
    ]);
  });

  it.each(['domain', 'application', 'infrastructure'])('cannot use the %s', async (zone) => {
    expect(await brokenRules(CONTRACT, `export * from '@food-drive/identity-${zone}';`)).toEqual([
      '@nx/enforce-module-boundaries',
    ]);
  });

  it('uses Zod, which the domain and the application never do', async () => {
    const code = `import { z } from 'zod';`;
    expect(await brokenRules(CONTRACT, code)).toEqual([]);
    for (const zone of ['domain', 'application']) {
      expect(await brokenRules(`libs/identity/${zone}/src/x.ts`, code)).toEqual([
        'no-restricted-imports',
      ]);
    }
  });

  it.each([`await import('zod');`, `const fs = require('node:fs');`])(
    'has no way around with %s',
    async (code) => {
      expect(await brokenRules(CONTRACT, code)).toEqual(['no-restricted-syntax']);
    },
  );

  it.each(['@angular/core', '@nestjs/common', 'node:fs'])('refuses %s', async (source) => {
    expect(await brokenRules(CONTRACT, `import * as x from '${source}';`)).toEqual([
      'no-restricted-imports',
    ]);
  });
});

describe('the screens of the website', () => {
  const USES_THEM = `export * from '@food-drive/identity-web';`;

  it('are put together by the website', async () => {
    expect(await brokenRules('apps/web/src/app/x.ts', USES_THEM)).toEqual([]);
  });

  it.each(['apps/api/src', 'libs/identity/contract/src', 'libs/identity/application/src'])(
    'are out of reach of %s',
    async (folder) => {
      expect(await brokenRules(`${folder}/x.ts`, USES_THEM)).toEqual([
        '@nx/enforce-module-boundaries',
      ]);
    },
  );
});
