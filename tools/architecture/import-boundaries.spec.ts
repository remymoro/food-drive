import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const eslint = new ESLint();

/** Lints a piece of code as if it were saved at this path. */
async function brokenRules(filePath: string, code: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath });
  return result.messages.map((message) => message.ruleId ?? message.message);
}

describe('the domain depends on nothing', () => {
  const RULE = 'libs/food-drive/domain/src/rule.ts';
  const SPEC = 'libs/food-drive/domain/src/rule.spec.ts';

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
      const file = `libs/food-drive/domain/src/rule.${extension}`;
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

  it('accepts a neighbouring file', async () => {
    expect(await brokenRules(RULE, `export { CONTEXT_NAME } from './index.js';`)).toEqual([]);
  });

  it('accepts vitest in a test, but still no framework', async () => {
    expect(await brokenRules(SPEC, `import { it } from 'vitest';`)).toEqual([]);
    expect(await brokenRules(SPEC, `import { Test } from '@nestjs/testing';`)).toEqual([
      'no-restricted-imports',
    ]);
  });
});
