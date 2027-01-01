import { defineConfig } from 'rolldown';

// One file for each program, with our own code and the helpers that the decorators need.
// The packages of node_modules stay outside.
const INSIDE = /^(\.|\/|@food-drive\/|@oxc-project\/runtime\/)/;

export default defineConfig(
  ['main', 'create-account'].map((name) => ({
    input: `apps/api/src/${name}.ts`,
    platform: 'node',
    external: (source) => !INSIDE.test(source),
    output: { file: `dist/api/${name}.js`, format: 'esm', sourcemap: true },
  })),
);
