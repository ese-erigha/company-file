import type { CompanyFileDatabase } from './create-database.ts'

type SqliteClient = {
  transaction?: (work: () => void) => () => void
}

/** Runs a sync transaction on better-sqlite3. Returns false when the driver is D1. */
export function runSqliteTransaction(database: CompanyFileDatabase, work: () => void): boolean {
  const client = (database as unknown as { $client?: SqliteClient }).$client
  if (typeof client?.transaction !== 'function') return false
  client.transaction(work)()
  return true
}
