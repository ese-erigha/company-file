import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { EMBEDDING_DIMENSION, EMBEDDING_INPUT_TYPE, FILE_TYPE, FORM } from 'company-file-domain'
import { ChunkRepository } from 'db'

import { openMemoryDatabase } from '../open-memory.ts'
import type { VectorIndex, VectorUpsert } from './vector-index.ts'
import { upsertCompanyVectors } from './upsert-company-vectors.ts'
import { waitForVectors } from './wait-for-vectors.ts'

const wideSpec = { length: EMBEDDING_DIMENSION }
const WIDE = Array.from(wideSpec, () => 0.1)

function recordingVectors(): VectorIndex & { deleted: string[][]; upserts: VectorUpsert[][] } {
  const deleted: string[][] = []
  const upserts: VectorUpsert[][] = []
  return {
    deleted,
    upserts,
    async deleteByIds(ids) {
      deleted.push(ids)
    },
    async upsert(vectors) {
      upserts.push(vectors)
    },
    async describe() {
      return { processedUpToDatetime: '2026-12-08T00:00:00.000Z' }
    },
    async query() {
      return { matches: [] }
    },
  }
}

describe('upsert company vectors', () => {
  it('when each chunk vector has the index width, then the previous ids are deleted and the upsert uses the company namespace', async () => {
    const chunks = new ChunkRepository(openMemoryDatabase())
    await chunks.replaceForCompany('microsoft', [
      {
        id: 'microsoft:chunk:0',
        companyId: 'microsoft',
        fileType: FILE_TYPE.html,
        form: FORM.tenK,
        filingDate: '2026-07-29',
        location: 'Item 1A',
        text: 'Supply risk.',
        archiveUrl: 'https://example.test/k',
      },
    ])
    const vectors = recordingVectors()

    const vectorInput = {
      chunks,
      embed: async (_text: string, inputType: string) => {
        assert.equal(inputType, EMBEDDING_INPUT_TYPE.document)
        return WIDE
      },
      vectors,
      companyId: 'microsoft',
      previousIds: ['microsoft:chunk:old'],
      now: () => '2026-12-08T01:00:00.000Z',
    }
    const upsertedAt = await upsertCompanyVectors(vectorInput)

    assert.equal(upsertedAt, '2026-12-08T01:00:00.000Z')
    assert.deepEqual(vectors.deleted, [['microsoft:chunk:old']])
    assert.equal(vectors.upserts[0]?.[0]?.namespace, 'microsoft')
    assert.equal(vectors.upserts[0]?.[0]?.metadata.fileType, FILE_TYPE.html)
    assert.equal(vectors.upserts[0]?.[0]?.id, 'microsoft:chunk:0')
  })

  it('when the embedder returns a short vector, then the upsert throws and Vectorize is not called', async () => {
    const chunks = new ChunkRepository(openMemoryDatabase())
    await chunks.replaceForCompany('microsoft', [
      {
        id: 'microsoft:chunk:0',
        companyId: 'microsoft',
        fileType: FILE_TYPE.html,
        form: FORM.tenK,
        filingDate: '2026-07-29',
        location: 'Item 1A',
        text: 'Supply risk.',
        archiveUrl: 'https://example.test/k',
      },
    ])
    const vectors = recordingVectors()

    await assert.rejects(
      () =>
        upsertCompanyVectors(shortVectorInput(chunks, vectors)),
      /The embedding width does not match the index/,
    )
    assert.deepEqual(vectors.deleted, [])
    assert.deepEqual(vectors.upserts, [])
  })
})

describe('wait for vectors', () => {
  it('when Vectorize processed the upsert before the recorded time, then the wait throws', async () => {
    const vectors = recordingVectors()

    await assert.rejects(
      () => waitForVectors(vectors, '2026-12-08T02:00:00.000Z'),
      /The vectors are not ready/,
    )
  })

  it('when Vectorize processed the upsert after the recorded time, then the wait finishes', async () => {
    const vectors = recordingVectors()

    await waitForVectors(vectors, '2026-12-07T00:00:00.000Z')
  })
})

function shortVectorInput(
  chunks: ChunkRepository,
  vectors: VectorIndex,
): Parameters<typeof upsertCompanyVectors>[0] {
  return {
    chunks,
    embed: async () => [1, 0, 0, 0],
    vectors,
    companyId: 'microsoft',
    previousIds: ['microsoft:chunk:old'],
  }
}
