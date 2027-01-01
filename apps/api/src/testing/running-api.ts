import type { AddressInfo } from 'node:net';
import type { LoggerService } from '@nestjs/common';
import type { Express } from 'express';
import { openDatabase } from '@food-drive/shared-infrastructure';
import { afterAll, beforeAll, beforeEach } from 'vitest';
import { type ApiOptions, createApi } from '../create-api.js';

/** Nothing listens there: most tests of the API need no database. */
const NOWHERE = 'postgresql://nobody:s3cret@127.0.0.1:1/nothing';

/** The real API, on a free port of this machine. The tests talk to it over HTTP. */
export function useRunningApi(options: () => Partial<ApiOptions> = () => ({})) {
  const logged: string[] = [];
  const keep = (...parts: unknown[]) => void logged.push(parts.join(' '));
  const logger: LoggerService = { log: () => {}, warn: keep, error: keep };
  let api: Awaited<ReturnType<typeof createApi>>;
  let address = '';
  beforeAll(async () => {
    api = await createApi({
      database: openDatabase(NOWHERE),
      publicOrigin: 'https://food-drive.example',
      logger,
      ...options(),
    });
    await api.listen(0, '127.0.0.1');
    address = `http://127.0.0.1:${(api.getHttpServer().address() as AddressInfo).port}`;
  });
  beforeEach(() => {
    logged.length = 0;
  });
  afterAll(() => api.close());
  return {
    logged,
    /** Every route that Express knows, whoever declared it. */
    routes: () => {
      const { router } = api.getHttpAdapter().getInstance() as Express;
      return router.stack.flatMap(({ route }) =>
        route
          ? route.stack.map(({ method }) => ({ method: method.toUpperCase(), path: route.path }))
          : [],
      );
    },
    call: (path: string, init?: RequestInit) => fetch(`${address}${path}`, init),
  };
}
