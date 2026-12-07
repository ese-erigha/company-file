import type { ParserContract, ParserResult } from './parser-contract.ts'

export type IngestStep = {
  do<T>(name: string, callback: () => Promise<T>): Promise<T>
}

export async function runCompanyIngest(input: {
  companyId: string
  step: IngestStep
  parser: ParserContract
}): Promise<ParserResult> {
  return input.step.do('parse the company', () => input.parser.parseCompany(input.companyId))
}
