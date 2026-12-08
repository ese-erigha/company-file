import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { ApiError, HttpClient } from './http-client'

const ORIGIN = 'https://api.example'

function jsonResponse(status: number, body: unknown): Response {
  const payload = JSON.stringify(body)
  const init = { status, headers: { 'content-type': 'application/json' } }
  return new Response(payload, init)
}

describe('http client', () => {
  it('when the token is sent, then the request carries a bearer header', async (t) => {
    let authorization: string | null = null
    t.mock.method(globalThis, 'fetch', async (_url: string, init?: RequestInit) => {
      authorization = new Headers(init?.headers).get('authorization')
      const body = { companies: [] }
      return jsonResponse(200, body)
    })
    const client = new HttpClient(ORIGIN)

    await client.get('/api/v1/admin/companies', 'typed-token')

    assert.equal(authorization, 'Bearer typed-token')
  })

  it('when the response is 401, then the error keeps the API message', async (t) => {
    const envelope = { error: { code: 'unauthorized', message: 'The admin token is missing or wrong.' } }
    t.mock.method(globalThis, 'fetch', async () => jsonResponse(401, envelope))
    const client = new HttpClient(ORIGIN)

    const failure = client.get('/api/v1/admin/companies', 'wrong')

    await assert.rejects(failure, (error: ApiError) => {
      assert.equal(error.status, 401)
      assert.equal(error.message, 'The admin token is missing or wrong.')
      return true
    })
  })
})
