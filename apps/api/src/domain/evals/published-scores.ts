export type PublishedScore = {
  id: string
  label: string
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
  publishedOn: string
  subject: string
  scores: PublishedScore[]
  financebench: FinanceBenchNote
}

const FINANCEBENCH_NOTE =
  'These questions name a fiscal year. This app stores the latest filing. A miss is often a different year. The paper marks answers by hand. This print checks whether the gold number or the gold sentence appears.'

export function publishedScores(): PublishedScores {
  const scores = [
    { id: 'recall', label: 'Recall', value: 0.679, detail: '19 of 28 passage questions' },
    { id: 'precision', label: 'Precision', value: 0.136, detail: 'Share of the top 5 citations that match' },
    { id: 'citationAccuracy', label: 'Citation accuracy', value: 0.536, detail: '15 of 28 passage questions' },
    { id: 'refusalAccuracy', label: 'Refusal accuracy', value: 0.364, detail: '4 of 11 refuse questions' },
    { id: 'figureAccuracy', label: 'Figure accuracy', value: 0.846, detail: '11 of 13 figure questions' },
  ]
  const financebench = { hits: 4, total: 36, refused: 14, accuracy: 0.111, note: FINANCEBENCH_NOTE }
  return { publishedOn: '2026-12-09', subject: 'Microsoft golden questions', scores, financebench }
}
