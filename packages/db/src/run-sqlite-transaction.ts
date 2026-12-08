import type { CompanyFileDatabase } from './create-database.ts'

type SqliteClient = {
  transaction?: (work: () => void) => () => void
}

type BatchRunner = {
  batch(statements: readonly unknown[]): Promise<unknown>
}

/** D1 rejects BEGIN. This sends the statements together. */
export async function runD1Batch(database: CompanyFileDatabase, statements: unknown[]): Promise<void> {
  await (database as unknown as BatchRunner).batch(statements)
}

/** Runs a sync transaction on better-sqlite3. Returns false when the driver is D1. */
export function runSqliteTransaction(database: CompanyFileDatabase, work: () => void): boolean {
  const client = (database as unknown as { $client?: SqliteClient }).$client
  if (typeof client?.transaction !== 'function') return false
  client.transaction(work)()
  return true
}
