export type ParseFact = {
  tag: string
  period: string
  kind: string
  unit: string
  value: string
  form: string
  filingDate: string
  archiveUrl: string
}

export type ParseChunk = {
  fileType: string
  form: string
  filingDate: string
  location: string
  text: string
  archiveUrl: string
}

export type ParseEntity = {
  chunkIndex: number
  name: string
  type: string
}

export type ParseBody = {
  ok: boolean
  failureReason: string
  cik: string
  facts: ParseFact[]
  chunks: ParseChunk[]
  entities?: ParseEntity[]
}

export function emptyParse(failureReason: string): ParseBody {
  return { ok: false, failureReason, cik: '', facts: [], chunks: [] }
}
