import { FACT_KIND, FILE_TYPE, type FactKind, type FileType } from '../company/company'

export const CITATION_TEXT = {
  TITLE: 'Citations',
  FILE_TYPE: 'File type',
  FORM: 'Form',
  FILED: 'Filed',
  LOCATION: 'Location',
  QUOTE: 'Quote',
  VALUE: 'Value',
  PERIOD: 'Period',
  TAG: 'Tag',
  KIND: 'Kind',
  OPEN_FILING: 'Open filing',
  EMPTY: 'This answer has no citation.',
} as const

export const FILE_TYPE_LABEL: Record<FileType, string> = {
  [FILE_TYPE.JSON]: 'JSON',
  [FILE_TYPE.HTML]: 'HTML',
  [FILE_TYPE.PDF]: 'PDF',
}

export const FACT_KIND_LABEL: Record<FactKind, string> = {
  [FACT_KIND.ANNUAL]: 'Annual',
  [FACT_KIND.QUARTERLY]: 'Quarterly',
}
