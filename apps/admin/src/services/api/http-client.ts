/** The code of a request that got no response. The API never sends this code. */
export const NETWORK_ERROR_CODE = 'network'

export type ApiErrorCode = string

export type ApiErrorDetail = {
  code: ApiErrorCode
  message: string
  status: number
}

export class ApiError extends Error {
  readonly code: ApiErrorCode
  readonly status: number

  constructor(detail: ApiErrorDetail, options?: ErrorOptions) {
    super(detail.message, options)
    this.name = 'ApiError'
    this.code = detail.code
    this.status = detail.status
  }
}

const HTTP_METHOD = { GET: 'GET', POST: 'POST' } as const

const JSON_HEADERS = { 'Content-Type': 'application/json' } as const

const INTERNAL_CODE = 'internal'

/** The one client of the admin app. Every request passes through `request`. */
export class HttpClient {
  private readonly baseUrl: string

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl
  }

  async get<T>(path: string, token: string): Promise<T> {
    const init = { method: HTTP_METHOD.GET }
    const response = await this.request(path, init, token)
    return (await response.json()) as T
  }

  async post<T>(path: string, body: unknown, token: string): Promise<T> {
    const payload = JSON.stringify(body)
    const init: RequestInit = { method: HTTP_METHOD.POST, headers: JSON_HEADERS, body: payload }
    const response = await this.request(path, init, token)
    return (await response.json()) as T
  }

  private async request(path: string, init: RequestInit, token: string): Promise<Response> {
    const response = await send(this.baseUrl + path, withToken(init, token))
    if (!response.ok) throw await toApiError(response)
    return response
  }
}

function withToken(init: RequestInit, token: string): RequestInit {
  const headers = new Headers(init.headers)
  headers.set('Authorization', `Bearer ${token.trim()}`)
  return { ...init, headers }
}

async function toApiError(response: Response): Promise<ApiError> {
  const envelope = await readEnvelope(response)
  const detail = {
    code: envelope?.code ?? INTERNAL_CODE,
    message: envelope?.message ?? fallbackMessage(response),
    status: response.status,
  }
  return new ApiError(detail)
}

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
