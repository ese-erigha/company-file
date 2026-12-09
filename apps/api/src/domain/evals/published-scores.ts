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
  subject: string
  scores: PublishedScore[]
  questions: GoldenQuestion[]
  financebench: FinanceBenchNote
}

const FINANCEBENCH_NOTE =
  'These questions name a fiscal year. This app stores the latest filing. A miss is often a different year. The paper marks answers by hand. This print checks whether the gold number or the gold sentence appears.'

export function publishedScores(): PublishedScores {
  const scores = [
    {
      id: 'recall',
      group: 'main' as const,
      label: 'The right passage is in the top 5',
      headline: '19 of 28',
      value: 0.679,
      detail: 'Passage questions. The other passages in the list can be extra.',
    },
    {
      id: 'citationAccuracy',
      group: 'main' as const,
      label: 'The first citation is the labeled passage',
      headline: '15 of 28',
      value: 0.536,
      detail: 'Passage questions.',
    },
    {
      id: 'figureAccuracy',
      group: 'main' as const,
      label: 'The stored number matches',
      headline: '11 of 13',
      value: 0.846,
      detail: 'Figure questions. The number comes from the fact table.',
    },
    {
      id: 'precision',
      group: 'note' as const,
      label: 'Precision',
      headline: '0.136',
      value: 0.136,
      detail:
        'The page shows 5 passages. The label allows 1. The best this score can be is 0.200. 0.136 means the right passage is usually in the list and the other four are extra.',
    },
    {
      id: 'refusalAccuracy',
      group: 'note' as const,
      label: 'Refusal',
      headline: '4 of 11',
      value: 0.364,
      detail: 'This is the weak check. The test marks 11 questions as questions to stop. The app stopped 4 of them.',
    },
  ]
  const financebench = { hits: 4, total: 36, refused: 14, accuracy: 0.111, note: FINANCEBENCH_NOTE }
  return { subject: 'Microsoft golden questions', scores, questions: GOLDEN_QUESTIONS, financebench }
}
