import type { AddressInfo } from 'node:net';
import { isReachable, openDatabase } from '@food-drive/shared-infrastructure';
import { createApi } from './create-api.js';
import { describeCrash } from './errors/describe-crash.js';
import { readSettings, SettingsError } from './settings.js';

try {
  const { databaseUrl, host, port, trustedProxyHops } = readSettings(process.env);
  const database = openDatabase(databaseUrl);
  if (!(await isReachable(database, 10_000))) {
    throw new SettingsError(
      'The database of DATABASE_URL does not answer, or does not let the API in.',
    );
  }
  const api = await createApi({ database, trustedProxyHops });
  await api.listen(port, host);
  const { address } = api.getHttpServer().address() as AddressInfo;
  console.log(`Listening on ${address}, port ${port}`);
  // Answers the requests that are already there, closes the database, then ends by itself.
  for (const signal of ['SIGTERM', 'SIGINT']) {
    process.once(signal, () => void api.close());
  }
} catch (error) {
  console.error(error instanceof SettingsError ? error.message : describeCrash(error));
  process.exit(1);
}
