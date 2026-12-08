export const FILE_TYPE = {
  json: 'json',
  html: 'html',
  pdf: 'pdf',
} as const

export type FileType = (typeof FILE_TYPE)[keyof typeof FILE_TYPE]

export const FORM = {
  tenK: '10-K',
  tenQ: '10-Q',
  ars: 'ARS',
} as const

export type Form = (typeof FORM)[keyof typeof FORM]

export const COMPANY_STATUS = {
  pending: 'pending',
  processing: 'processing',
  ready: 'ready',
  failed: 'failed',
} as const

export type CompanyStatus = (typeof COMPANY_STATUS)[keyof typeof COMPANY_STATUS]

export const ENTITY = {
  product: 'product',
  segment: 'segment',
  subsidiary: 'subsidiary',
  officer: 'officer',
} as const

export type EntityType = (typeof ENTITY)[keyof typeof ENTITY]

export const ROUTE = {
  figure: 'figure',
  html: 'html',
  pdf: 'pdf',
  refuse: 'refuse',
  graph: 'graph',
} as const

export type Route = (typeof ROUTE)[keyof typeof ROUTE]

export const FACT_KIND = {
  annual: 'annual',
  quarterly: 'quarterly',
} as const

export type FactKind = (typeof FACT_KIND)[keyof typeof FACT_KIND]

export const FIGURE = {
  revenue: 'revenue',
  cash: 'cash',
  operatingCashFlow: 'operatingCashFlow',
  stockBasedCompensation: 'stockBasedCompensation',
} as const

export type Figure = (typeof FIGURE)[keyof typeof FIGURE]

export const ERROR_CODE = {
  validationFailed: 'validation_failed',
  unauthorized: 'unauthorized',
  notFound: 'not_found',
  conflict: 'conflict',
  rateLimited: 'rate_limited',
  internal: 'internal',
} as const

export type ErrorCode = (typeof ERROR_CODE)[keyof typeof ERROR_CODE]

function includesValue(set: Record<string, string>, value: string): boolean {
  return Object.values(set).includes(value)
}

export function isFileType(value: string): value is FileType {
  return includesValue(FILE_TYPE, value)
}

export function isForm(value: string): value is Form {
  return includesValue(FORM, value)
}

export function isCompanyStatus(value: string): value is CompanyStatus {
  return includesValue(COMPANY_STATUS, value)
}

export function isRoute(value: string): value is Route {
  return includesValue(ROUTE, value)
}

export function isFactKind(value: string): value is FactKind {
  return includesValue(FACT_KIND, value)
}

export function isFigure(value: string): value is Figure {
  return includesValue(FIGURE, value)
}

export function isEntityType(value: string): value is EntityType {
  return includesValue(ENTITY, value)
}

export function isErrorCode(value: string): value is ErrorCode {
  return includesValue(ERROR_CODE, value)
}
