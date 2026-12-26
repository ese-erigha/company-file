import { EMBEDDING_INPUT_TYPE, FILE_TYPE, FORM, PASSAGE_LIMIT, type FileType, type Form } from 'company-file-domain'
import type { ChunkRecord, ChunkRepository, Embedder } from 'db'

import { queryChunkIds } from '../../vectors/query-chunk-ids.ts'
import type { VectorIndex } from '../../vectors/vector-index.ts'
import type { Citation } from './answer-body.ts'
import { fourDigitYear } from './select-period.ts'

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
      const stored = yearPassages(
        await chunks.listByCompanyAndFileType(query.companyId, query.fileType),
        query.question,
      )
      const merged = mergePassages(keyword, semantic, PASSAGE_LIMIT)
      const prepared = await rerankMerged(query.question, query.fileType, yearPassages(merged, query.question), stored, rerank)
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
  if (fileType === FILE_TYPE.pdf) return preferPdfPage(found, stored)
  if (fileType !== FILE_TYPE.html || !question.toLowerCase().includes('risk')) return found.slice(0, PASSAGE_LIMIT)
  const item = stored.find((row) => row.location === 'Item 1A' && row.form === FORM.tenK)
  if (item === undefined) return found.slice(0, PASSAGE_LIMIT)
  return placeFirst(item, found)
}

function preferPdfPage(found: ChunkRecord[], stored: ChunkRecord[]): ChunkRecord[] {
  const preferred = preferredPdfPage(stored)
  if (preferred === undefined) return found.slice(0, PASSAGE_LIMIT)
  return placeFirst(preferred, found)
}

function placeFirst(page: ChunkRecord, passages: ChunkRecord[]): ChunkRecord[] {
  return [page, ...passages.filter((row) => row.id !== page.id)].slice(0, PASSAGE_LIMIT)
}

function preferredPdfPage(stored: ChunkRecord[]): ChunkRecord | undefined {
  const pages = stored
    .filter((row) => row.fileType === FILE_TYPE.pdf)
    .slice()
    .sort((left, right) => Number(left.location) - Number(right.location))
  const letter = pages.find((row) => isLetterPage(row.text))
  if (letter !== undefined) return letter
  const business = pages.find((row) => isBusinessStart(row.text))
  if (business !== undefined) return business
  return pages.find((row) => isReadableNarrative(row.text))
}

function isBusinessStart(text: string): boolean {
  const lower = text.toLowerCase()
  if (lower.includes('item 1a')) return false
  return /item\s*1[\s.\-–]*business/.test(lower)
}

function isLetterPage(text: string): boolean {
  const lower = text.toLowerCase()
  return (
    lower.includes('dear shareholder') ||
    lower.includes('dear fellow shareholder') ||
    lower.includes('to our shareholders') ||
    lower.includes('letter to shareholders') ||
    lower.includes('a note from') ||
    lower.includes('message from our ceo') ||
    lower.includes("john's letter") ||
    lower.includes('chief executive')
  )
}

function isReadableNarrative(text: string): boolean {
  if (text.length < 100) return false
  if (letterShare(text) < 0.55) return false
  const lower = text.toLowerCase()
  if (lower.includes('securities and exchange commission') && lower.includes('form 10-k')) return false
  if (lower.includes('indicate by check mark')) return false
  if (lower.includes('table of contents')) return false
  if (lower.includes('item 1a') && lower.includes('item 1')) return false
  if (lower.includes('financial highlights')) return false
  if (lower.includes('when the following terms')) return false
  if (isAbbreviationPage(text)) return false
  return true
}

function letterShare(text: string): number {
  let letters = 0
  for (const char of text) {
    if ((char >= 'A' && char <= 'Z') || (char >= 'a' && char <= 'z')) letters += 1
  }
  return letters / text.length
}

function isAbbreviationPage(text: string): boolean {
  const words = text.split(/\s+/).filter((word) => word.length > 1)
  if (words.length === 0) return false
  const caps = words.filter((word) => word === word.toUpperCase() && /[A-Z]/.test(word))
  return caps.length / words.length > 0.25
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

export function yearPassages(rows: ChunkRecord[], question: string): ChunkRecord[] {
  const year = fourDigitYear(question)
  if (year === null) return rows
  const next = String(Number(year) + 1)
  const matched = rows.filter((row) => row.filingDate.startsWith(year) || row.filingDate.startsWith(next))
  return matched.length === 0 ? rows : matched
}

function asForm(value: string): Form {
  if (value === FORM.tenQ) return FORM.tenQ
  if (value === FORM.ars) return FORM.ars
  return FORM.tenK
}
