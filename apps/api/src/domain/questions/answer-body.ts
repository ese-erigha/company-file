import type { FactKind, FileType, Form, Route } from 'company-file-domain'

export type Citation = {
  fileType: FileType
  form: Form
  filingDate: string
  location: string
  quote: string
  archiveUrl: string
  tag?: string
  period?: string
  kind?: FactKind
  unit?: string
  value?: string
}

export type AnswerBody = {
  answer: string
  route: Route
  citations: Citation[]
}
