import { publishedScores } from '../../api/src/domain/evals/published-scores.ts'
import { STOP_TEXT } from '../src/company/company.constants.ts'
import { FixtureRequestError, FixtureStore } from './fixture-store.ts'
import { errorResponse, jsonResponse } from './send-response.ts'

const COMPANIES_PATH = '/companies'
const EVALS_PATH = '/evals'

/** Answers one public /api/v1 request from the fixture store. */
export async function answerRequest(store: FixtureStore, request: Request): Promise<Response> {
  try {
    return await route(store, request)
  } catch (failure) {
    if (failure instanceof FixtureRequestError) return errorResponse(failure.status, failure.code, failure.message)
    return errorResponse(500, 'internal', 'Something went wrong.')
  }
}

async function route(store: FixtureStore, request: Request): Promise<Response> {
  const url = new URL(request.url)
  const { pathname } = url
  const method = request.method

  if (method === 'GET' && pathname === EVALS_PATH) return jsonResponse(200, publishedScores())
  if (method === 'GET' && pathname === COMPANIES_PATH) return listOrSearch(store, url)
  if (method === 'GET') {
    const companyId = readCompanyId(pathname, '')
    if (companyId !== undefined) return oneCompany(store, companyId)
  }
  if (method === 'POST') {
    const companyId = readCompanyId(pathname, '/questions')
    if (companyId !== undefined) return ask(store, companyId, request)
  }
  return errorResponse(404, 'not_found', 'That route does not exist.')
}

function listOrSearch(store: FixtureStore, url: URL): Response {
  if (!url.searchParams.has('name')) {
    const body = { companies: store.listReady() }
    return jsonResponse(200, body)
  }
  const companies = store.findByName(url.searchParams.get('name') ?? '')
  if (companies.length === 0) return errorResponse(404, 'not_found', STOP_TEXT.UNKNOWN)
  const body = { companies }
  return jsonResponse(200, body)
}

function oneCompany(store: FixtureStore, companyId: string): Response {
  return jsonResponse(200, store.requireCompany(companyId))
}

async function ask(store: FixtureStore, companyId: string, request: Request): Promise<Response> {
  const body = await readJson(request)
  const question = isRecord(body) ? body.question : undefined
  return jsonResponse(200, store.answerQuestion(companyId, question))
}

function readCompanyId(pathname: string, suffix: string): string | undefined {
  const prefix = `${COMPANIES_PATH}/`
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
