import { emphasizeNumbers } from '../scores/emphasize-numbers'
import { QuestionList } from '../scores/question-list'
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
      {scores.isLoading ? <Skeleton className="mt-8 h-72 rounded-2xl" aria-label={SCORES_TEXT.LOADING} /> : null}
      {scores.error ? <ErrorMessage className="mt-8" message={readErrorText(scores.error)} /> : null}
      {published ? (
        <div className="mt-4">
          <p className="text-sm leading-6 text-mute">{emphasizeNumbers(published.about)}</p>
          <p className="mt-3 text-sm leading-6 text-mute">{emphasizeNumbers(published.split)}</p>
          <ul className="mt-4 space-y-3">
            {published.scores
              .filter((score) => score.group === 'main')
              .map((score) => (
                <li key={score.id}>
                  <SurfaceCard className="px-4 py-4">
                    <p className="text-2xl font-semibold text-ink">{score.headline}</p>
                    <p className="mt-2 text-[15px] font-medium text-ink">{score.label}</p>
                    <p className="mt-1 text-sm text-mute">{score.detail}</p>
                  </SurfaceCard>
                </li>
              ))}
          </ul>
          <h2 className="mt-10 text-[13px] font-semibold tracking-wide text-mute uppercase">{SCORES_TEXT.MORE}</h2>
          <ul className="mt-4 space-y-3">
            {published.scores
              .filter((score) => score.group === 'note')
              .map((score) => (
                <li key={score.id}>
                  <SurfaceCard className="px-4 py-4">
                    <p className="text-[15px] font-medium text-ink">
                      {score.label}. {score.headline}.
                    </p>
                    <p className="mt-2 text-sm text-mute">{score.detail}</p>
                  </SurfaceCard>
                </li>
              ))}
          </ul>
          <h2 className="mt-10 text-[13px] font-semibold tracking-wide text-mute uppercase">{SCORES_TEXT.FINANCEBENCH}</h2>
          <SurfaceCard className="mt-4 px-4 py-4">
            <p className="text-sm text-mute">{published.financebench.note}</p>
            <p className="mt-2 text-sm text-ink">
              {published.financebench.hits} of {published.financebench.total} answers matched. The app refused{' '}
              {published.financebench.refused}.
            </p>
          </SurfaceCard>
          <QuestionList questions={published.questions} note={published.questionsNote} />
        </div>
      ) : null}
    </div>
  )
}
