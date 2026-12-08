import { COMPANY_STATUS, FORM } from 'company-file-domain'

import type { ApiDeps } from '../api-deps.ts'
import type { ApiEnv } from '../worker-env.ts'
import { depsFromEnv } from '../worker-env.ts'
import { filingDatesFromRecent, needsFilingRefresh, type FilingDates } from './filing-refresh.ts'

const SUBMISSIONS_URL = 'https://data.sec.gov/submissions/CIK'

export async function runDailyCheck(env: ApiEnv): Promise<void> {
  const email = env.SEC_CONTACT_EMAIL?.trim() ?? ''
  if (email === '') return
  const deps = depsFromEnv(env)
  const companies = await deps.companies.listAll()
  for (const row of companies) {
    if (row.cik.trim() === '' || row.status === COMPANY_STATUS.processing) continue
    const stored = await storedDates(deps, row.id)
    if (stored.tenK === null && stored.ars === null) continue
    const latest = await latestOnSec(row.cik, email)
    if (latest === null || !needsFilingRefresh(stored, latest)) continue
    await deps.ingest.start(row.id)
    const processingStatus = {
      id: row.id,
      status: COMPANY_STATUS.processing,
      failureReason: '',
      updatedAt: Date.now(),
    }
    await deps.companies.setStatus(processingStatus)
  }
}

async function storedDates(deps: ApiDeps, companyId: string): Promise<FilingDates> {
  const tenK = laterDate(
    await deps.facts.latestFilingDate(companyId, FORM.tenK),
    await deps.chunks.latestFilingDate(companyId, FORM.tenK),
  )
  const ars = laterDate(
    await deps.facts.latestFilingDate(companyId, FORM.ars),
    await deps.chunks.latestFilingDate(companyId, FORM.ars),
  )
  return { tenK, ars }
}

async function latestOnSec(cik: string, email: string): Promise<FilingDates | null> {
  const init = {
    headers: {
      'User-Agent': `Company File ${email}`,
      Accept: 'application/json',
    },
  }
  const response = await fetch(`${SUBMISSIONS_URL}${cik}.json`, init)
  if (!response.ok) return null
  const body = (await response.json()) as { filings?: { recent?: { form?: unknown; filingDate?: unknown } } }
  const recent = body.filings?.recent
  if (recent === undefined) return null
  return filingDatesFromRecent(recent)
}

function laterDate(left: string | null, right: string | null): string | null {
  if (left === null) return right
  if (right === null) return left
  return left > right ? left : right
}
