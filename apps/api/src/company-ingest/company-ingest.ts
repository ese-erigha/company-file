import { WorkflowEntrypoint, type WorkflowEvent, type WorkflowStep } from 'cloudflare:workers'

import { ingestLock } from '../ingest-lock.ts'
import { parserWithoutDownload } from './parser-contract.ts'
import { runCompanyIngest } from './run-company-ingest.ts'

export type CompanyIngestParams = {
  companyId: string
}

export class CompanyIngest extends WorkflowEntrypoint<Record<string, unknown>, CompanyIngestParams> {
  async run(event: WorkflowEvent<CompanyIngestParams>, step: WorkflowStep): Promise<void> {
    try {
      await runCompanyIngest({
        companyId: event.payload.companyId,
        step,
        parser: parserWithoutDownload,
      })
    } finally {
      ingestLock.finish()
    }
  }
}
