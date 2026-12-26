import { getHttpClient } from './client'
import { EVAL_PATH } from './endpoints'

export type PathScore = {
  id: string
  headline: string
  label: string
  detail: string
}

export type ScoreMiss = {
  question: string
  expected: string
  returned: string
}

export type GoldenQuestion = {
  id: string
  question: string
  kind: string
}

export type PublishedScores = {
  claim: string
  check: string
  paths: PathScore[]
  firstCitation: string
  misses: ScoreMiss[]
  limits: string[]
  tryPath: string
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
