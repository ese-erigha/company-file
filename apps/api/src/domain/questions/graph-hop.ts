import { FILE_TYPE, PASSAGE_LIMIT, ROUTE } from 'company-file-domain'
import type { ChunkRecord } from 'db'
import type { StoredMention } from 'db'

import type { AnswerBody } from './answer-body.ts'
import { refuseAnswer } from './figure-answer.ts'
import { namesMatch } from './name-match.ts'
import { citationFromChunk, type PassageSearch } from './search-passages.ts'

export async function hopAnswer(input: {
  companyId: string
  question: string
  search: PassageSearch
  mentions: StoredMention[]
  chunks: ChunkRecord[]
}): Promise<AnswerBody> {
  const searchInput = {
    companyId: input.companyId,
    fileType: FILE_TYPE.html,
    question: input.question,
  }
  const passages = await input.search.search(searchInput)
  const start = passages[0]
  if (start === undefined) return refuseAnswer()
  const startNames = namesOn(input.mentions, start.id)
  const hops = input.chunks.filter((chunk) => chunkHops(chunk, start, startNames, input.mentions))
  if (hops.length === 0) return refuseAnswer()
  const chosen = [start, ...hops.slice(0, PASSAGE_LIMIT)]
  const citations = chosen.map((chunk) => citationFromChunk(chunk))
  const first = citations[0]
  if (first === undefined) return refuseAnswer()
  return { answer: first.quote, route: ROUTE.graph, citations }
}

function namesOn(mentions: StoredMention[], chunkId: string): string[] {
  return mentions.filter((mention) => mention.chunkId === chunkId).map((mention) => mention.name)
}

function chunkHops(chunk: ChunkRecord, start: ChunkRecord, startNames: string[], mentions: StoredMention[]): boolean {
  if (chunk.id === start.id) return false
  if (chunk.companyId !== start.companyId) return false
  if (chunk.location === start.location && chunk.fileType === start.fileType) return false
  const names = namesOn(mentions, chunk.id)
  return names.some((name) => startNames.some((startName) => namesMatch(startName, name)))
}
