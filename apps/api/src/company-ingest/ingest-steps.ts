export const INGEST_STEP = {
  downloadAndStore: 'download and store',
  upsertVectors: 'upsert vectors',
  waitForVectors: 'wait for vectors',
  markReady: 'mark ready',
  parseCompany: 'parse the company',
} as const
