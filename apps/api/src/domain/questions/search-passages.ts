import { EMBEDDING_INPUT_TYPE, FILE_TYPE, FORM, PASSAGE_LIMIT, type FileType, type Form } from 'company-file-domain'
import type { ChunkRecord, ChunkRepository, Embedder } from 'db'

import type { Citation } from './answer-body.ts'

export type PassageQuery = {
  companyId: string
  fileType: FileType
  question: string
}

export type PassageSearch = {
  search(query: PassageQuery): Promise<ChunkRecord[]>
}

export function passageSearch(chunks: ChunkRepository, embed: Embedder): PassageSearch {
  return {
    async search(query: PassageQuery) {
      const keyword = await chunks.searchKeywords({
        companyId: query.companyId,
        fileType: query.fileType,
        query: query.question,
        limit: PASSAGE_LIMIT,
      })
      const semantic = await semanticPassages(chunks, embed, query)
      return mergePassages(keyword, semantic, PASSAGE_LIMIT)
    },
  }
}

async function semanticPassages(
  chunks: ChunkRepository,
  embed: Embedder,
  query: PassageQuery,
): Promise<ChunkRecord[]> {
  const rows = await chunks.listByCompanyAndFileType(query.companyId, query.fileType)
  const questionVector = await embed(query.question, EMBEDDING_INPUT_TYPE.query)
  const scored: { row: ChunkRecord; score: number }[] = []
  for (const row of rows) {
    const vector = readVector(row.embedding)
    if (vector === null) continue
    scored.push({ row, score: cosine(questionVector, vector) })
  }
  scored.sort((left, right) => right.score - left.score)
  return scored.slice(0, PASSAGE_LIMIT).map((item) => item.row)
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

function readVector(value: string | null): number[] | null {
  if (value === null) return null
  try {
    const parsed: unknown = JSON.parse(value)
    if (!Array.isArray(parsed) || !parsed.every((item) => typeof item === 'number')) return null
    return parsed
  } catch {
    return null
  }
}

function cosine(left: number[], right: number[]): number {
  const length = Math.max(left.length, right.length)
  let dot = 0
  let leftSquare = 0
  let rightSquare = 0
  for (let index = 0; index < length; index += 1) {
    const leftValue = left[index] ?? 0
    const rightValue = right[index] ?? 0
    dot += leftValue * rightValue
    leftSquare += leftValue * leftValue
    rightSquare += rightValue * rightValue
  }
  if (leftSquare === 0 || rightSquare === 0) return 0
  return dot / Math.sqrt(leftSquare * rightSquare)
}
