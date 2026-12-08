import { COMPANY_STATUS } from 'company-file-domain'
import type { ChunkRepository, CompanyRepository, FactRepository, NewChunkRecord, NewFactRecord } from 'db'

import type { ParseBody } from './parse-body.ts'

export async function applyParseResult(input: {
  companies: CompanyRepository
  facts: FactRepository
  chunks: ChunkRepository
  companyId: string
  parsed: ParseBody
  now: number
  markReady?: boolean
}): Promise<typeof COMPANY_STATUS.ready | typeof COMPANY_STATUS.failed> {
  if (!input.parsed.ok) {
    const reason = input.parsed.failureReason === '' ? 'The download failed.' : input.parsed.failureReason
    const failedStatus = {
      id: input.companyId,
      status: COMPANY_STATUS.failed,
      failureReason: reason,
      updatedAt: input.now,
    }
    await input.companies.setStatus(failedStatus)
    return COMPANY_STATUS.failed
  }
  await input.companies.setCik(input.companyId, input.parsed.cik, input.now)
  await input.facts.replaceForCompany(input.companyId, factRows(input.companyId, input.parsed))
  await input.chunks.replaceForCompany(input.companyId, chunkRows(input.companyId, input.parsed))
  if (input.markReady === false) return COMPANY_STATUS.ready
  const readyStatus = {
    id: input.companyId,
    status: COMPANY_STATUS.ready,
    failureReason: '',
    updatedAt: input.now,
  }
  await input.companies.setStatus(readyStatus)
  return COMPANY_STATUS.ready
}

function factRows(companyId: string, parsed: ParseBody): NewFactRecord[] {
  return parsed.facts.map((fact, index) => ({
    id: `${companyId}:fact:${index}`,
    companyId,
    tag: fact.tag,
    period: fact.period,
    kind: fact.kind,
    unit: fact.unit,
    value: fact.value,
    form: fact.form,
    filingDate: fact.filingDate,
    archiveUrl: fact.archiveUrl,
  }))
}

function chunkRows(companyId: string, parsed: ParseBody): NewChunkRecord[] {
  return parsed.chunks.map((chunk, index) => ({
    id: `${companyId}:chunk:${index}`,
    companyId,
    fileType: chunk.fileType,
    form: chunk.form,
    filingDate: chunk.filingDate,
    location: chunk.location,
    text: chunk.text,
    archiveUrl: chunk.archiveUrl,
  }))
}
