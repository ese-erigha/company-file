export const COMPANY_STATUS = {
  PENDING: 'pending',
  PROCESSING: 'processing',
  READY: 'ready',
  FAILED: 'failed',
} as const

export type CompanyStatus = (typeof COMPANY_STATUS)[keyof typeof COMPANY_STATUS]

export const FILE_TYPE = {
  JSON: 'json',
  HTML: 'html',
  PDF: 'pdf',
} as const

export type FileType = (typeof FILE_TYPE)[keyof typeof FILE_TYPE]

export const FILING_FORM = {
  TEN_K: '10-K',
  TEN_Q: '10-Q',
  ARS: 'ARS',
} as const

export type FilingForm = (typeof FILING_FORM)[keyof typeof FILING_FORM]

export const ANSWER_ROUTE = {
  FIGURE: 'figure',
  HTML: 'html',
  PDF: 'pdf',
  REFUSE: 'refuse',
} as const

export type AnswerRoute = (typeof ANSWER_ROUTE)[keyof typeof ANSWER_ROUTE]

export const FACT_KIND = {
  ANNUAL: 'annual',
  QUARTERLY: 'quarterly',
} as const

export type FactKind = (typeof FACT_KIND)[keyof typeof FACT_KIND]

export type Company = {
  id: string
  legalName: string
  commonName: string
  status: CompanyStatus
  failureReason: string | null
  updatedAt: number
}

export type Citation = {
  fileType: FileType
  form: FilingForm
  filingDate: string
  location: string
  quote: string
  archiveUrl?: string
  tag?: string
  period?: string
  kind?: FactKind
  unit?: string
  value?: string
}

export type Answer = {
  answer: string
  route: AnswerRoute
  citations: Citation[]
}
