import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { ApiError, HttpClient, NETWORK_ERROR_CODE } from './http-client'

const ORIGIN = 'https://api.example'

function jsonResponse(status: number, body: unknown): Response {
  const payload = JSON.stringify(body)
  const init = { status, headers: { 'content-type': 'application/json' } }
  return new Response(payload, init)
}

describe('http client', () => {
  it('when the response holds the error envelope, then the error keeps its code and message', async (t) => {
    const envelope = { error: { code: 'not_found', message: 'This company is private or unknown.' } }
    t.mock.method(globalThis, 'fetch', async () => jsonResponse(404, envelope))
    const client = new HttpClient(ORIGIN)

    const failure = client.get('/api/v1/companies?name=Stripe')

    await assert.rejects(failure, (error: ApiError) => {
      assert.equal(error.code, 'not_found')
      assert.equal(error.message, 'This company is private or unknown.')
      assert.equal(error.status, 404)
      return true
    })
  })

  it('when no response arrives, then the error code is network', async (t) => {
    t.mock.method(globalThis, 'fetch', async () => {
      throw new TypeError('Failed to fetch')
    })
    const client = new HttpClient(ORIGIN)

    const failure = client.get('/api/v1/companies')

    await assert.rejects(failure, (error: ApiError) => {
      assert.equal(error.code, NETWORK_ERROR_CODE)
      assert.equal(error.status, 0)
      return true
    })
  })
})
