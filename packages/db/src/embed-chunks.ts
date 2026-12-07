import { EMBEDDING_INPUT_TYPE, type EmbeddingInputType } from 'company-file-domain'

import type { ChunkRepository } from './repositories/chunk.repository.ts'

export type Embedder = (text: string, inputType: EmbeddingInputType) => Promise<number[]>

/** Writes one vector on each chunk row for the company. Facts are not a parameter. */
export async function writeChunkEmbeddings(
  chunks: ChunkRepository,
  companyId: string,
  embed: Embedder,
): Promise<void> {
  const rows = await chunks.listByCompany(companyId)
  const updates: { id: string; embedding: string }[] = []
  for (const row of rows) {
    const vector = await embed(row.text, EMBEDDING_INPUT_TYPE.document)
    updates.push({ id: row.id, embedding: JSON.stringify(vector) })
  }
  await chunks.setEmbeddings(updates)
}
