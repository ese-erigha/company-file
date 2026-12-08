import { drizzle } from 'drizzle-orm/d1'

import * as schema from './schema/index.ts'

export function createDatabase(client: Parameters<typeof drizzle>[0]) {
  const options = { schema }
  return drizzle(client, options)
}

export type CompanyFileDatabase = ReturnType<typeof createDatabase>
