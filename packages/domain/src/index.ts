export const PACKAGE_NAME = 'company-file-domain'

export {
  COMPANY_STATUS,
  ENTITY,
  ERROR_CODE,
  FACT_KIND,
  FIGURE,
  FILE_TYPE,
  FORM,
  ROUTE,
  isCompanyStatus,
  isEntityType,
  isErrorCode,
  isFactKind,
  isFigure,
  isFileType,
  isForm,
  isRoute,
} from './closed-sets.ts'
export type { CompanyStatus, EntityType, ErrorCode, FactKind, Figure, FileType, Form, Route } from './closed-sets.ts'
export { PHASE_ONE_ROUTES, ROUTE_EXAMPLES } from './examples.ts'
export {
  PASSAGE_LIMIT,
  QUESTION_GLOBAL_HOURLY_LIMIT,
  QUESTION_HOURLY_LIMIT,
  QUESTION_MAX_CHARS,
  QUESTION_WINDOW_MS,
  ROUTE_MIN_SIMILARITY,
  SEC_MAX_REQUESTS_PER_SECOND,
} from './limits.ts'
export { ANSWER_MODEL_ID, EMBEDDING_DIMENSION, EMBEDDING_INPUT_TYPE, EMBEDDING_MODEL_ID, ENTITY_MODEL_ID, FIGURE_TAGS, RERANK_MODEL_ID } from './models.ts'
export type { EmbeddingInputType } from './models.ts'
export { STOP_SENTENCE } from './sentences.ts'
export { isOutOfScopeQuestion } from './out-of-scope.ts'
