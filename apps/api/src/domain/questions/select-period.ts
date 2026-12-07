import { FACT_KIND } from 'company-file-domain'
import type { FactRecord } from 'db'

const YEAR = /(?:^|\D)((?:19|20)\d{2})(?!\d)/

export function fourDigitYear(question: string): string | null {
  const match = YEAR.exec(question)
  return match?.[1] ?? null
}

/** No 4-digit year selects the newest annual fact. A missing year returns null. */
export function selectAnnualFact(facts: readonly FactRecord[], question: string): FactRecord | null {
  const annual = facts.filter((fact) => fact.kind === FACT_KIND.annual)
  const year = fourDigitYear(question)
  if (year === null) return newest(annual)
  return annual.find((fact) => fact.period.startsWith(year)) ?? null
}

function newest(facts: readonly FactRecord[]): FactRecord | null {
  let selected: FactRecord | null = null
  for (const fact of facts) {
    if (selected === null || fact.period > selected.period) selected = fact
  }
  return selected
}
