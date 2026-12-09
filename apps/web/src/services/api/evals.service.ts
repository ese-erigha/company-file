import { getHttpClient } from './client'
import { EVAL_PATH } from './endpoints'

export type PublishedScore = {
  id: string
  group: 'main' | 'note'
  label: string
  headline: string
  value: number
  detail: string
}

export type PublishedScores = {
  publishedOn: string
  subject: string
  scores: PublishedScore[]
  financebench: {
    hits: number
    total: number
    refused: number
    accuracy: number
    note: string
  }
}

/** Reads the saved public scores. */
export async function readScores(): Promise<PublishedScores> {
  return getHttpClient().get<PublishedScores>(EVAL_PATH)
}
