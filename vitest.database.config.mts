import { defineConfig } from 'vitest/config';

/** The tests that need a real PostgreSQL. Run them with npm run test:database. */
export default defineConfig({
  test: {
    include: ['{apps,libs}/**/*.db.spec.ts'],
    exclude: ['**/node_modules/**', '**/dist/**'],
    hookTimeout: 30_000,
  },
});
