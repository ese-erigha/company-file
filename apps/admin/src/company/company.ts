export const COMPANY_STATUS = {
  PENDING: 'pending',
  PROCESSING: 'processing',
  READY: 'ready',
  FAILED: 'failed',
} as const

export type CompanyStatus = (typeof COMPANY_STATUS)[keyof typeof COMPANY_STATUS]

export type Company = {
  id: string
  legalName: string
  commonName: string
  status: CompanyStatus
  failureReason: string | null
  updatedAt: number
}
