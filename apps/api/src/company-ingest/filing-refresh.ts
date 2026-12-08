import { FORM } from 'company-file-domain'

export type FilingDates = {
  tenK: string | null
  ars: string | null
}

export function needsFilingRefresh(stored: FilingDates, latest: FilingDates): boolean {
  if (stored.tenK === null && stored.ars === null) return false
  return isNewer(latest.tenK, stored.tenK) || isNewer(latest.ars, stored.ars)
}

export function latestFormDate(recent: { form?: unknown; filingDate?: unknown }, form: string): string | null {
  if (!Array.isArray(recent.form) || !Array.isArray(recent.filingDate)) return null
  let best: string | null = null
  for (let index = 0; index < recent.form.length; index += 1) {
    if (recent.form[index] !== form) continue
    const date = recent.filingDate[index]
    if (typeof date !== 'string') continue
    if (best === null || date > best) best = date
  }
  return best
}

export function filingDatesFromRecent(recent: { form?: unknown; filingDate?: unknown }): FilingDates {
  return {
    tenK: latestFormDate(recent, FORM.tenK),
    ars: latestFormDate(recent, FORM.ars),
  }
}

function isNewer(latest: string | null, stored: string | null): boolean {
  if (latest === null) return false
  if (stored === null) return true
  return latest > stored
}
