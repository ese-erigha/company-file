import { FixtureRequestError, FixtureStore, requireAdmin } from './fixture-store.ts'
import { errorResponse, jsonResponse } from './send-response.ts'

const COMPANIES_PATH = '/admin/companies'

/** Answers one admin /api/v1 request from the fixture store. */
export async function answerRequest(store: FixtureStore, request: Request): Promise<Response> {
  try {
    requireAdmin(request)
    return await route(store, request)
  } catch (failure) {
    if (failure instanceof FixtureRequestError) return errorResponse(failure.status, failure.code, failure.message)
    return errorResponse(500, 'internal', 'Something went wrong.')
  }
}

async function route(store: FixtureStore, request: Request): Promise<Response> {
  const url = new URL(request.url)
  const { pathname } = url
  if (request.method === 'GET' && pathname === COMPANIES_PATH) {
    const body = { companies: store.list() }
    return jsonResponse(200, body)
  }
  if (request.method === 'POST' && pathname === COMPANIES_PATH) return create(store, request)
  if (request.method === 'POST') {
    const companyId = readRetryId(pathname)
    if (companyId !== undefined) return jsonResponse(200, store.retry(companyId))
  }
  return errorResponse(404, 'not_found', 'That route does not exist.')
}

async function create(store: FixtureStore, request: Request): Promise<Response> {
  const body = await readJson(request)
  const legalName = isRecord(body) ? body.legalName : undefined
  const commonName = isRecord(body) ? body.commonName : undefined
  return jsonResponse(201, store.add(legalName, commonName))
}

function readRetryId(pathname: string): string | undefined {
  const prefix = `${COMPANIES_PATH}/`
  const suffix = '/retries'
  if (!pathname.startsWith(prefix) || !pathname.endsWith(suffix)) return undefined
  const raw = pathname.slice(prefix.length, pathname.length - suffix.length)
  if (raw === '' || raw.includes('/')) return undefined
  return decodeURIComponent(raw)
}

async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json()
  } catch {
    return undefined
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}
