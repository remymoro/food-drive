import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'libs/shared/infrastructure/prisma/schema.prisma',
  migrations: { path: 'libs/shared/infrastructure/prisma/migrations' },
  // Generating the client needs no database, so the address may be missing.
  datasource: { url: process.env.DATABASE_URL ?? '' },
});
