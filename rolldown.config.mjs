import { defineConfig } from 'rolldown';

// One file for our own code, and for the helpers that the decorators need. The packages
// of node_modules stay outside.
const INSIDE = /^(\.|\/|@food-drive\/|@oxc-project\/runtime\/)/;

export default defineConfig({
  input: 'apps/api/src/main.ts',
  platform: 'node',
  external: (source) => !INSIDE.test(source),
  output: { file: 'dist/api/main.js', format: 'esm', sourcemap: true },
});
