import { GOLDEN_QUESTIONS, type GoldenQuestion } from './golden-questions.ts'

export type PublishedScore = {
  id: string
  group: 'main' | 'note'
  label: string
  headline: string
  value: number
  detail: string
}

export type FinanceBenchNote = {
  hits: number
  total: number
  refused: number
  accuracy: number
  note: string
}

export type PublishedScores = {
  about: string
  split: string
  scores: PublishedScore[]
  questionsNote: string
  questions: GoldenQuestion[]
  financebench: FinanceBenchNote
}

const ABOUT =
  'This page shows one saved check. The check asked 55 questions about Microsoft. The questions do not name Microsoft. The same list can be asked about any company this app stores.'

const SPLIT =
  'A section is one part of the yearly form, or one page of the printed report. Of the 55 questions, 28 look for a section and 13 ask for a dollar amount. 11 have no answer in the files, and 3 ask about a link between two sections.'

const QUESTIONS_NOTE =
  'These questions were written in the project before this page. The list below is that file.'

const FINANCEBENCH_NOTE =
  'FinanceBench is a public list of finance questions. These questions name a year. This app stores the latest report. A miss is often a different year. People marked the answers by hand. This check looks for the marked number or the marked sentence in the answer.'

export function publishedScores(): PublishedScores {
  const scores = [
    {
      id: 'recall',
      group: 'main' as const,
      label: 'The right section was one of the five the app showed.',
      headline: '28 of 28',
      value: 1,
      detail: 'The other four can be extra.',
    },
    {
      id: 'citationAccuracy',
      group: 'main' as const,
      label: 'The first section the app showed was the right one.',
      headline: '27 of 28',
      value: 0.964,
      detail: 'These are the same 28 questions.',
    },
    {
      id: 'figureAccuracy',
      group: 'main' as const,
      label: 'The number in the answer matched the stored number.',
      headline: '11 of 13',
      value: 0.846,
      detail: 'The amount comes from a table the app stored.',
    },
    {
      id: 'precision',
      group: 'note' as const,
      label: 'Extra sections',
      headline: '0.200',
      value: 0.2,
      detail:
        'The app shows 5 sections. The test marks 1 as the right one. The best this count can be is 0.200. A result of 0.200 means the right section is in the five. The other four are extra.',
    },
    {
      id: 'refusalAccuracy',
      group: 'note' as const,
      label: 'Refused to answer',
      headline: '11 of 11',
      value: 1,
      detail:
        'The test has 11 questions with no answer in the files. The app refused all 11.',
    },
  ]
  const financebench = { hits: 4, total: 36, refused: 19, accuracy: 0.111, note: FINANCEBENCH_NOTE }
  return {
    about: ABOUT,
    split: SPLIT,
    scores,
    questionsNote: QUESTIONS_NOTE,
    questions: GOLDEN_QUESTIONS,
    financebench,
  }
}
