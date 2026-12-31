import type { AddressInfo } from 'node:net';
import { openDatabase } from '@food-drive/shared-infrastructure';
import { createApi } from './create-api.js';
import { readSettings, SettingsError } from './settings.js';

try {
  const { databaseUrl, host, port } = readSettings(process.env);
  const api = await createApi({ database: openDatabase(databaseUrl) });
  await api.listen(port, host);
  const { address } = api.getHttpServer().address() as AddressInfo;
  console.log(`Listening on ${address}, port ${port}`);
  // Answers the requests that are already there, closes the database, then ends by itself.
  for (const signal of ['SIGTERM', 'SIGINT']) {
    process.once(signal, () => void api.close());
  }
} catch (error) {
  console.error(error instanceof SettingsError ? error.message : error);
  process.exit(1);
}
