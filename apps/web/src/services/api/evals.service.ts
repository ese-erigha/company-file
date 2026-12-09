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

export type GoldenQuestion = {
  id: string
  question: string
  kind: string
}

export type PublishedScores = {
  about: string
  split: string
  scores: PublishedScore[]
  questionsNote: string
  questions: GoldenQuestion[]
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
