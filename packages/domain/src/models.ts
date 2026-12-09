export const EMBEDDING_MODEL_ID = 'mongodb/voyage-4'

export const ANSWER_MODEL_ID = 'anthropic/claude-haiku-5.5'

export const RERANK_MODEL_ID = 'mongodb/rerank-3'

/** Local name finder in the ingest container. OpenRouter does not host it. */
export const ENTITY_MODEL_ID = 'urchade/gliner_large-v2.1'

export const EMBEDDING_DIMENSION = 1024

export const EMBEDDING_INPUT_TYPE = {
  document: 'document',
  query: 'query',
} as const

export type EmbeddingInputType = (typeof EMBEDDING_INPUT_TYPE)[keyof typeof EMBEDDING_INPUT_TYPE]

/** XBRL tags the fact query reads. The model does not choose a tag. */
export const FIGURE_TAGS = {
  revenue: [
    'us-gaap:Revenues',
    'us-gaap:RevenueFromContractWithCustomerExcludingAssessedTax',
    'us-gaap:SalesRevenueNet',
  ],
  cash: ['us-gaap:CashAndCashEquivalentsAtCarryingValue'],
  operatingCashFlow: ['us-gaap:NetCashProvidedByUsedInOperatingActivities'],
  stockBasedCompensation: ['us-gaap:ShareBasedCompensation'],
} as const
