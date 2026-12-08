import { EMBEDDING_DIMENSION, EMBEDDING_INPUT_TYPE } from 'company-file-domain'
import type { ChunkRepository, Embedder } from 'db'

import type { VectorIndex, VectorUpsert } from './vector-index.ts'

const DELETE_BATCH = 100

export async function upsertCompanyVectors(input: {
  chunks: ChunkRepository
  embed: Embedder
  vectors: VectorIndex
  companyId: string
  previousIds: string[]
  now?: () => string
}): Promise<string | null> {
  const rows = await input.chunks.listByCompany(input.companyId)
  if (rows.length === 0) return null
  const upserts: VectorUpsert[] = []
  for (const row of rows) {
    const values = await input.embed(row.text, EMBEDDING_INPUT_TYPE.document)
    if (values.length !== EMBEDDING_DIMENSION) {
      throw new Error('The embedding width does not match the index.')
    }
    const upsert = {
      id: row.id,
      values,
      namespace: input.companyId,
      metadata: { fileType: row.fileType, form: row.form },
    }
    upserts.push(upsert)
  }
  await deleteIds(input.vectors, input.previousIds)
  const upsertedAt = (input.now ?? (() => new Date().toISOString()))()
  await input.vectors.upsert(upserts)
  return upsertedAt
}

async function deleteIds(vectors: VectorIndex, ids: string[]): Promise<void> {
  for (let index = 0; index < ids.length; index += DELETE_BATCH) {
    await vectors.deleteByIds(ids.slice(index, index + DELETE_BATCH))
  }
}
