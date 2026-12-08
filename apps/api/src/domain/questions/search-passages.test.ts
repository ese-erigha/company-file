import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { FILE_TYPE, FORM } from 'company-file-domain'
import type { ChunkRecord } from 'db'

import { orderPassages } from './search-passages.ts'

function chunk(id: string, location: string, form: string): ChunkRecord {
  return {
    id,
    companyId: 'apple',
    fileType: FILE_TYPE.html,
    form,
    filingDate: '2025-11-01',
    location,
    text: location,
    archiveUrl: 'https://example.test/k.htm',
  }
}

describe('order passages', () => {
  it('when a risk question ranks another section first, then Item 1A of the 10-K is first', () => {
    const item1 = chunk('item-1', 'Item 1', FORM.tenK)
    const item1a = chunk('item-1a', 'Item 1A', FORM.tenK)
    const stored = [item1, item1a]

    const ordered = orderPassages('What risks does the company face?', FILE_TYPE.html, [item1], stored)

    assert.equal(ordered[0]?.location, 'Item 1A')
    assert.equal(ordered[0]?.form, FORM.tenK)
  })

  it('when the search finds nothing, then the stored passages are returned', () => {
    const page = chunk('page-1', '1', FORM.ars)
    page.fileType = FILE_TYPE.pdf

    const ordered = orderPassages('What does the glossy report say?', FILE_TYPE.pdf, [], [page])

    assert.equal(ordered.length, 1)
    assert.equal(ordered[0]?.fileType, FILE_TYPE.pdf)
  })
})
