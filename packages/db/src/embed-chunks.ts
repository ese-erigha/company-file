import type { EmbeddingInputType } from 'company-file-domain'

export type Embedder = (text: string, inputType: EmbeddingInputType) => Promise<number[]>
