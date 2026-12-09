import { EMBEDDING_INPUT_TYPE, FILE_TYPE, FORM, PASSAGE_LIMIT, type FileType, type Form } from 'company-file-domain'
import type { ChunkRecord, ChunkRepository, Embedder } from 'db'

import { queryChunkIds } from '../../vectors/query-chunk-ids.ts'
import type { VectorIndex } from '../../vectors/vector-index.ts'
import type { Citation } from './answer-body.ts'

export type PassageQuery = {
  companyId: string
  fileType: FileType
  question: string
}

export type PassageSearch = {
  search(query: PassageQuery): Promise<ChunkRecord[]>
}

export type Reranker = (question: string, passages: ChunkRecord[]) => Promise<ChunkRecord[]>

export function passageSearch(
  chunks: ChunkRepository,
  embed: Embedder,
  vectors: VectorIndex,
  rerank?: Reranker,
): PassageSearch {
  return {
    async search(query: PassageQuery) {
      const keywordInput = {
        companyId: query.companyId,
        fileType: query.fileType,
        query: query.question,
        limit: PASSAGE_LIMIT,
      }
      const keyword = await chunks.searchKeywords(keywordInput)
      const semantic = await semanticPassages(chunks, embed, vectors, query)
      const stored = await chunks.listByCompanyAndFileType(query.companyId, query.fileType)
      const merged = mergePassages(keyword, semantic, PASSAGE_LIMIT)
      const prepared = await rerankMerged(query.question, query.fileType, merged, stored, rerank)
      return prepared
    },
  }
}

export async function rerankMerged(
  question: string,
  fileType: FileType,
  merged: ChunkRecord[],
  stored: ChunkRecord[],
  rerank?: Reranker,
): Promise<ChunkRecord[]> {
  const reranked = rerank === undefined || merged.length < 2 ? merged : await rerank(question, merged)
  return orderPassages(question, fileType, reranked, stored)
}

export function applyRerankOrder(passages: ChunkRecord[], indexes: number[]): ChunkRecord[] {
  const ordered: ChunkRecord[] = []
  for (const index of indexes) {
    const row = passages[index]
    if (row !== undefined && !ordered.includes(row)) ordered.push(row)
  }
  if (ordered.length === 0) return passages
  for (const row of passages) {
    if (!ordered.includes(row)) ordered.push(row)
  }
  return ordered
}

async function semanticPassages(
  chunks: ChunkRepository,
  embed: Embedder,
  vectors: VectorIndex,
  query: PassageQuery,
): Promise<ChunkRecord[]> {
  const questionVector = await embed(query.question, EMBEDDING_INPUT_TYPE.query)
  const vectorQuery = {
    companyId: query.companyId,
    fileType: query.fileType,
    vector: questionVector,
    topK: PASSAGE_LIMIT,
  }
  const ids = await queryChunkIds(vectors, vectorQuery)
  if (ids.length === 0) return []
  const rows = await chunks.listByCompanyAndFileType(query.companyId, query.fileType)
  const byId = new Map(rows.map((row) => [row.id, row]))
  return ids.flatMap((id) => {
    const row = byId.get(id)
    return row === undefined ? [] : [row]
  })
}

export function orderPassages(
  question: string,
  fileType: FileType,
  passages: ChunkRecord[],
  stored: ChunkRecord[],
): ChunkRecord[] {
  const found = passages.length === 0 ? stored.slice(0, PASSAGE_LIMIT) : passages
  if (fileType !== FILE_TYPE.html || !question.toLowerCase().includes('risk')) return found.slice(0, PASSAGE_LIMIT)
  const item = stored.find((row) => row.location === 'Item 1A' && row.form === FORM.tenK)
  if (item === undefined) return found.slice(0, PASSAGE_LIMIT)
  return [item, ...found.filter((row) => row.id !== item.id)].slice(0, PASSAGE_LIMIT)
}

export function mergePassages(keyword: ChunkRecord[], semantic: ChunkRecord[], limit: number): ChunkRecord[] {
  const rank = new Map<string, number>()
  const byId = new Map<string, ChunkRecord>()
  for (const [index, row] of keyword.entries()) {
    rank.set(row.id, index)
    byId.set(row.id, row)
  }
  for (const [index, row] of semantic.entries()) {
    byId.set(row.id, row)
    const current = rank.get(row.id)
    if (current === undefined || index < current) rank.set(row.id, index)
  }
  return [...rank.entries()]
    .sort((left, right) => left[1] - right[1])
    .slice(0, limit)
    .flatMap(([id]) => {
      const row = byId.get(id)
      return row === undefined ? [] : [row]
    })
}

export function citationFromChunk(row: ChunkRecord): Citation {
  return {
    fileType: row.fileType === FILE_TYPE.pdf ? FILE_TYPE.pdf : row.fileType === FILE_TYPE.json ? FILE_TYPE.json : FILE_TYPE.html,
    form: asForm(row.form),
    filingDate: row.filingDate,
    location: row.location,
    quote: row.text.slice(0, 500),
    archiveUrl: row.archiveUrl,
  }
}

function asForm(value: string): Form {
  if (value === FORM.tenQ) return FORM.tenQ
  if (value === FORM.ars) return FORM.ars
  return FORM.tenK
}
