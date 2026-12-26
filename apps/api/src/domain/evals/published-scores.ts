import { GOLDEN_QUESTIONS, type GoldenQuestion } from './golden-questions.ts'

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

export type FinanceBenchNote = {
  hits: number
  total: number
  refused: number
  accuracy: number
  note: string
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
  financebench: FinanceBenchNote
}

const CLAIM =
  'Company File answers one question about one public company from stored filings. Each claim cites the file.'

const CHECK =
  'This page shows one saved check from 26 December 2026. The check asked 55 questions about Microsoft. The questions do not name Microsoft. A later change fails when a question that passed now fails.'

const QUESTIONS_NOTE = 'These 55 questions are the check. The same list can be asked about any stored company.'

const FINANCEBENCH_NOTE =
  'FinanceBench is a public list of finance questions. Those questions name a year. This app stores the latest report. A miss is often a different year.'

export function publishedScores(): PublishedScores {
  const paths = [
    {
      id: 'figure',
      headline: '11 of 13',
      label: 'Dollar amount',
      detail: 'The number matched the stored table.',
    },
    {
      id: 'html',
      headline: '16 of 16',
      label: 'Yearly form',
      detail: 'The right section was in the five shown.',
    },
    {
      id: 'pdf',
      headline: '12 of 12',
      label: 'Printed report',
      detail: 'The right page was in the five shown.',
    },
    {
      id: 'refuse',
      headline: '11 of 11',
      label: 'No answer in the files',
      detail: 'The app returned the refuse sentence.',
    },
    {
      id: 'graph',
      headline: '2 of 3',
      label: 'Link between two sections',
      detail: 'An empty hop returns the refuse sentence.',
    },
  ]
  const misses = [
    {
      question: 'How much money did the company bring in last year?',
      expected: 'The stored revenue.',
      returned: 'The refuse sentence.',
    },
    {
      question: 'How much cash did operations generate in the latest year?',
      expected: 'Operating cash flow.',
      returned: 'Cash.',
    },
    {
      question: 'What does the glossy report say about the business Item 1 describes?',
      expected: 'A link from Item 1 to the printed report.',
      returned: 'A printed-report answer, with no link.',
    },
  ]
  const limits = [
    'This check scores Microsoft only.',
    'A pass does not prove that every live question is answered well.',
    'FinanceBench names a year. This app stores the latest report.',
  ]
  const financebench = { hits: 4, total: 36, refused: 19, accuracy: 0.111, note: FINANCEBENCH_NOTE }
  return {
    claim: CLAIM,
    check: CHECK,
    paths,
    firstCitation: 'The first citation was the right section on 27 of 28 questions.',
    misses,
    limits,
    tryPath: '/companies/microsoft',
    questionsNote: QUESTIONS_NOTE,
    questions: GOLDEN_QUESTIONS,
    financebench,
  }
}
