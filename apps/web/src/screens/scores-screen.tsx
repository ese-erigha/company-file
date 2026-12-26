import { Link } from 'react-router-dom'

import { emphasizeNumbers } from '../scores/emphasize-numbers'
import { QuestionList } from '../scores/question-list'
import { SCORES_TEXT } from '../scores/scores.constants'
import { useScores } from '../scores/use-scores'
import { useDocumentTitle } from '../shell/use-document-title'
import { ErrorMessage } from '../ui/error-message'
import { readErrorText } from '../ui/error-text'
import { Skeleton } from '../ui/skeleton'

export function ScoresScreen() {
  const scores = useScores()
  useDocumentTitle(SCORES_TEXT.TITLE)
  const published = scores.scores

  return (
    <div className="mx-auto max-w-3xl pb-24">
      <h1 className="text-[28px] font-semibold tracking-[-0.03em] text-ink">{SCORES_TEXT.TITLE}</h1>
      {scores.isLoading ? <Skeleton className="mt-8 h-72 rounded-2xl" aria-label={SCORES_TEXT.LOADING} /> : null}
      {scores.error ? <ErrorMessage className="mt-8" message={readErrorText(scores.error)} /> : null}
      {published ? (
        <div className="mt-4">
          <p className="text-[15px] leading-6 text-ink">{published.claim}</p>
          <p className="mt-3 text-sm leading-6 text-mute">{emphasizeNumbers(published.check)}</p>
          <h2 className="mt-8 text-[13px] font-semibold tracking-wide text-mute uppercase">{SCORES_TEXT.PATHS}</h2>
          <ul className="mt-3 divide-y divide-line/70 border-y border-line/70">
            {published.paths.map((path) => (
              <li key={path.id} className="flex items-baseline justify-between gap-4 py-3">
                <div>
                  <p className="text-[15px] font-medium text-ink">{path.label}</p>
                  <p className="mt-0.5 text-sm text-mute">{path.detail}</p>
                </div>
                <p className="shrink-0 text-lg font-semibold text-ink">{path.headline}</p>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-mute">{emphasizeNumbers(published.firstCitation)}</p>
          <h2 className="mt-8 text-[13px] font-semibold tracking-wide text-mute uppercase">{SCORES_TEXT.MISSES}</h2>
          <ul className="mt-3 space-y-4">
            {published.misses.map((miss) => (
              <li key={miss.question}>
                <p className="text-[15px] font-medium text-ink">{miss.question}</p>
                <p className="mt-1 text-sm text-mute">
                  {SCORES_TEXT.EXPECTED}: {miss.expected} {SCORES_TEXT.RETURNED}: {miss.returned}
                </p>
              </li>
            ))}
          </ul>
          <h2 className="mt-8 text-[13px] font-semibold tracking-wide text-mute uppercase">{SCORES_TEXT.LIMITS}</h2>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-mute">
            {published.limits.map((limit) => (
              <li key={limit}>{limit}</li>
            ))}
          </ul>
          <p className="mt-4 text-sm">
            <Link to={published.tryPath} className="font-medium text-ink underline underline-offset-2">
              {SCORES_TEXT.TRY}
            </Link>
          </p>
          <h2 className="mt-8 text-[13px] font-semibold tracking-wide text-mute uppercase">{SCORES_TEXT.FINANCEBENCH}</h2>
          <p className="mt-3 text-sm leading-6 text-mute">{published.financebench.note}</p>
          <p className="mt-2 text-sm text-ink">
            {published.financebench.hits} of {published.financebench.total} answers matched. The app refused{' '}
            {published.financebench.refused}.
          </p>
          <QuestionList questions={published.questions} note={published.questionsNote} />
        </div>
      ) : null}
    </div>
  )
}
