import { COMPANY_STATUS } from 'company-file-domain'

/** Matches the container maxInstances in cloudflare.config.ts. */
export const INGEST_SLOTS = 2

export function companiesForNextSlot(
  companyIds: readonly string[],
  statusById: ReadonlyMap<string, string>,
  started: ReadonlySet<string>,
): string[] {
  const processing = [...statusById.values()].filter((status) => status === COMPANY_STATUS.processing).length
  const room = INGEST_SLOTS - processing
  if (room <= 0) return []
  const waiting = companyIds.filter((id) => !started.has(id) && statusById.get(id) !== COMPANY_STATUS.processing)
  return waiting.slice(0, room)
}

export function queueIsDone(
  companyIds: readonly string[],
  statusById: ReadonlyMap<string, string>,
  started: ReadonlySet<string>,
): boolean {
  if (started.size < companyIds.length) return false
  return companyIds.every((id) => statusById.get(id) !== COMPANY_STATUS.processing)
}
