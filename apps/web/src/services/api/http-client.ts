/** The code of a request that got no response. The API never sends this code. */
export const NETWORK_ERROR_CODE = 'network'

export type ApiErrorCode = string

export type ApiErrorDetail = {
  code: ApiErrorCode
  message: string
  status: number
  retryAfterSeconds?: number
}

export class ApiError extends Error {
  readonly code: ApiErrorCode
  readonly status: number
  readonly retryAfterSeconds?: number

  constructor(detail: ApiErrorDetail, options?: ErrorOptions) {
    super(detail.message, options)
    this.name = 'ApiError'
    this.code = detail.code
    this.status = detail.status
    this.retryAfterSeconds = detail.retryAfterSeconds
  }
}

const HTTP_METHOD = { GET: 'GET', POST: 'POST' } as const

const JSON_HEADERS = { 'Content-Type': 'application/json' } as const

const INTERNAL_CODE = 'internal'

/** The one client of the app. Every request passes through `request`. */
export class HttpClient {
  private readonly baseUrl: string

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl
  }

  async get<T>(path: string): Promise<T> {
    const init = { method: HTTP_METHOD.GET }
    const response = await this.request(path, init)
    return (await response.json()) as T
  }

  async post<T>(path: string, body: unknown): Promise<T> {
    const payload = JSON.stringify(body)
    const init: RequestInit = { method: HTTP_METHOD.POST, headers: JSON_HEADERS, body: payload }
    const response = await this.request(path, init)
    return (await response.json()) as T
  }

  private async request(path: string, init: RequestInit): Promise<Response> {
    const response = await send(this.baseUrl + path, init)
    if (!response.ok) throw await toApiError(response)
    return response
  }
}

/** Reads the error envelope: `{ error: { code, message } }`. */
async function toApiError(response: Response): Promise<ApiError> {
  const envelope = await readEnvelope(response)
  const detail = {
    code: envelope?.code ?? INTERNAL_CODE,
    message: envelope?.message ?? fallbackMessage(response),
    status: response.status,
    retryAfterSeconds: retryAfterSeconds(response),
  }
  return new ApiError(detail)
}

function retryAfterSeconds(response: Response): number | undefined {
  const header = response.headers.get('Retry-After')
  if (header === null) return undefined
  const seconds = Number.parseInt(header, 10)
  if (!Number.isFinite(seconds) || seconds < 1) return undefined
  return seconds
}

/** Gives every failure the shape of an ApiError, so a component reads one type. */
export function asApiError(failure: unknown): ApiError {
  if (failure instanceof ApiError) return failure
  const options = { cause: failure }
  return new ApiError(networkFailure(), options)
}

async function send(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init)
  } catch (cause) {
    if (isAbortError(cause)) throw cause
    const options = { cause }
    throw new ApiError(networkFailure(), options)
  }
}

function networkFailure(): ApiErrorDetail {
  return { code: NETWORK_ERROR_CODE, message: 'The server did not respond.', status: 0 }
}

function isAbortError(failure: unknown): boolean {
  return failure instanceof Error && failure.name === 'AbortError'
}

async function readEnvelope(response: Response): Promise<{ code: string; message: string } | undefined> {
  let body: unknown
  try {
    body = await response.json()
  } catch {
    return undefined
  }
  if (!isRecord(body) || !isRecord(body.error)) return undefined
  const { code, message } = body.error
  if (typeof code !== 'string' || typeof message !== 'string') return undefined
  return { code, message }
}

function fallbackMessage(response: Response): string {
  return response.statusText === '' ? 'Something went wrong.' : response.statusText
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
