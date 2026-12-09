import { useEffect, useState } from 'react'

import { asApiError, type ApiError } from '../services/api/http-client'
import { readScores, type PublishedScores } from '../services/api/evals.service'

export type ScoresState = {
  scores: PublishedScores | null
  isLoading: boolean
  error: ApiError | null
}

const LOADING: ScoresState = { scores: null, isLoading: true, error: null }

/** Loads the public scores one time, when the scores screen opens. */
export function useScores(): ScoresState {
  const [state, setState] = useState<ScoresState>(LOADING)

  useEffect(() => {
    let isCurrent = true

    async function load() {
      try {
        const scores = await readScores()
        const loadedState = { scores, isLoading: false, error: null }
        if (isCurrent) setState(loadedState)
      } catch (failure) {
        const failedState = { scores: null, isLoading: false, error: asApiError(failure) }
        if (isCurrent) setState(failedState)
      }
    }

    void load()
    return () => {
      isCurrent = false
    }
  }, [])

  return state
}
