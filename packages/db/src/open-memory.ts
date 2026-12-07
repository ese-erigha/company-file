import { readdirSync, readFileSync } from 'node:fs'

import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'

import type { CompanyFileDatabase } from './create-database.ts'
import * as schema from './schema/index.ts'

export function openMemoryDatabase(): CompanyFileDatabase {
  const sqlite = new Database(':memory:')
  const directory = new URL('../../../infra/migrations/', import.meta.url)
  const files = readdirSync(directory)
    .filter((name) => name.endsWith('.sql'))
    .sort()
  for (const name of files) sqlite.exec(readFileSync(new URL(name, directory), 'utf8'))
  return drizzle(sqlite, { schema }) as unknown as CompanyFileDatabase
}
