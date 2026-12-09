import { SCORES_TEXT } from '../scores/scores.constants'
import { useScores } from '../scores/use-scores'
import { useDocumentTitle } from '../shell/use-document-title'
import { ErrorMessage } from '../ui/error-message'
import { readErrorText } from '../ui/error-text'
import { Skeleton } from '../ui/skeleton'
import { SurfaceCard } from '../ui/surface-card'

export function ScoresScreen() {
  const scores = useScores()
  useDocumentTitle(SCORES_TEXT.TITLE)
  const published = scores.scores

  return (
    <div className="mx-auto max-w-3xl pb-24">
      <h1 className="text-[28px] font-semibold tracking-[-0.03em] text-ink">{SCORES_TEXT.TITLE}</h1>
      <p className="mt-2 text-sm text-mute">{SCORES_TEXT.LEAD}</p>
      {scores.isLoading ? <Skeleton className="mt-8 h-72 rounded-2xl" aria-label={SCORES_TEXT.LOADING} /> : null}
      {scores.error ? <ErrorMessage className="mt-8" message={readErrorText(scores.error)} /> : null}
      {published ? (
        <div className="mt-8">
          <p className="text-sm text-mute">
            {published.subject}. {published.publishedOn}.
          </p>
          <ul className="mt-4 space-y-3">
            {published.scores.map((score) => (
              <li key={score.id}>
                <SurfaceCard className="flex items-baseline justify-between gap-4 px-4 py-3">
                  <div>
                    <p className="text-[15px] font-medium text-ink">{score.label}</p>
                    <p className="mt-1 text-sm text-mute">{score.detail}</p>
                  </div>
                  <p className="text-lg font-semibold text-ink">{score.value.toFixed(3)}</p>
                </SurfaceCard>
              </li>
            ))}
          </ul>
          <SurfaceCard className="mt-6 px-4 py-4">
            <p className="text-[15px] font-medium text-ink">{SCORES_TEXT.FINANCEBENCH}</p>
            <p className="mt-2 text-sm text-ink">
              {published.financebench.hits} {SCORES_TEXT.HITS} of {published.financebench.total}.{' '}
              {published.financebench.refused} {SCORES_TEXT.REFUSED}. {published.financebench.accuracy.toFixed(3)}.
            </p>
            <p className="mt-2 text-sm text-mute">{published.financebench.note}</p>
          </SurfaceCard>
        </div>
      ) : null}
    </div>
  )
}
