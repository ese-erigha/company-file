import { NETWORK_ERROR_CODE, type ApiErrorCode } from '../services/api/http-client'

/** The parts of an error that the UI shows. */
export type ErrorDetail = {
  code: ApiErrorCode
  message: string
  retryAfterSeconds?: number
}

export const ERROR_TEXT = {
  NETWORK: 'Company File could not reach the server. Check the connection and try again.',
} as const

/** The API owns each message. The UI replaces only a failed connection. */
export function readErrorText(error: ErrorDetail): string {
  if (error.code === NETWORK_ERROR_CODE) return ERROR_TEXT.NETWORK
  const wait = waitSentence(error.retryAfterSeconds)
  if (wait === '') return error.message
  return `${error.message} ${wait}`
}

function waitSentence(seconds: number | undefined): string {
  if (seconds === undefined || seconds < 1) return ''
  const minutes = Math.max(1, Math.ceil(seconds / 60))
  const unit = minutes === 1 ? 'minute' : 'minutes'
  return `You can ask again in ${minutes} ${unit}.`
}
