import { AsyncLocalStorage } from 'node:async_hooks';
import { PrismaPg } from '@prisma/adapter-pg';
import { Prisma, PrismaClient } from './generated/client.js';

/** The connection that the adapters of every context share. */
export type Database = PrismaClient;

export function openDatabase(url: string): Database {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) });
}

/**
 * Where an adapter sends its queries. It cannot open a transaction by itself: Prisma
 * runs a list given to `$transaction` outside the transaction that is already open.
 */
type Connection = Omit<Prisma.TransactionClient, '$transaction'>;

const running = new AsyncLocalStorage<{ database: Database; connection: Connection }>();

/**
 * Runs the work entirely or not at all. Every adapter that the work calls takes part,
 * without knowing: they all ask `connectionOf` where to send their queries. Inside a
 * transaction that is already open, the work simply joins it.
 */
export function inTransaction<Result>(
  database: Database,
  work: () => Promise<Result>,
  { waitMs = 5_000 } = {},
): Promise<Result> {
  if (running.getStore()?.database === database) {
    return work();
  }
  return database.$transaction((connection) => running.run({ database, connection }, work), {
    maxWait: waitMs,
    // This limit also counts the time spent waiting for a lock.
    timeout: waitMs + 10_000,
  });
}

/** The transaction that is open, or the database itself when there is none. */
export function connectionOf(database: Database): Connection {
  const current = running.getStore();
  return current?.database === database ? current.connection : database;
}

/** The transaction waited too long for a connection or a lock. Nothing was saved. */
export function isWaitTimeout(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) {
    return false;
  }
  const cause = (error.meta?.driverAdapterError as { cause?: { originalCode?: string } })?.cause;
  return error.code === 'P2028' || cause?.originalCode === '55P03';
}

/** Whether the database answers, soon enough. */
export async function isReachable(database: Database, withinMs = 2_000): Promise<boolean> {
  const answer = database.$queryRaw`SELECT 1`.then(
    () => true,
    () => false,
  );
  const tooLate = new Promise<boolean>((resolve) => {
    setTimeout(() => resolve(false), withinMs).unref();
  });
  return Promise.race([answer, tooLate]);
}

/** PostgreSQL refused a row because a unique value is already used. */
export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}
