import { useState } from 'react'

import type { Answer } from '../company/company'
import { asApiError, type ApiError } from '../services/api/http-client'
import { askCompanyQuestion } from '../services/api/questions.service'

export type AskState = {
  question: string
  answer: Answer | null
  isPending: boolean
  error: ApiError | null
}

const IDLE: AskState = { question: '', answer: null, isPending: false, error: null }

/** Posts one question. A rejected question stays an error and does not become an answer. */
export function useAskQuestion(companyId: string) {
  const [state, setState] = useState<AskState>(IDLE)

  async function ask(question: string) {
    const pendingState = { question, answer: null, isPending: true, error: null }
    setState(pendingState)
    try {
      const answer = await askCompanyQuestion(companyId, question)
      const readyState = { question, answer, isPending: false, error: null }
      setState(readyState)
    } catch (failure) {
      const failedState = { question, answer: null, isPending: false, error: asApiError(failure) }
      setState(failedState)
    }
  }

  return { state, ask }
}
