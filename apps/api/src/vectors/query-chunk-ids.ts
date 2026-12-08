import { EMBEDDING_DIMENSION } from 'company-file-domain'

import type { VectorIndex, VectorQuery } from './vector-index.ts'

export async function queryChunkIds(
  vectors: VectorIndex,
  input: { companyId: string; fileType: string; vector: number[]; topK: number },
): Promise<string[]> {
  if (input.vector.length !== EMBEDDING_DIMENSION) {
    throw new Error('The embedding width does not match the index.')
  }
  const query: VectorQuery = {
    topK: input.topK,
    namespace: input.companyId,
    filter: { fileType: input.fileType },
    returnValues: false,
    returnMetadata: 'none',
  }
  const result = await vectors.query(input.vector, query)
  return (result.matches ?? []).map((match) => match.id)
}
