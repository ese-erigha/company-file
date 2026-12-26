import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { FILE_TYPE, FORM } from 'company-file-domain'
import type { ChunkRecord } from 'db'

import { applyRerankOrder, orderPassages, rerankMerged, type Reranker } from './search-passages.ts'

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

  it('when the reranker puts another section first, then a risk question still starts with Item 1A', async () => {
    const item1 = chunk('item-1', 'Item 1', FORM.tenK)
    const item1a = chunk('item-1a', 'Item 1A', FORM.tenK)
    const rerank: Reranker = async () => [item1, item1a]

    const ordered = await rerankMerged('What risks does the company face?', FILE_TYPE.html, [item1a, item1], [item1, item1a], rerank)

    assert.equal(ordered[0]?.location, 'Item 1A')
  })

  it('when the rerank indexes are reversed, then the passage order follows those indexes', () => {
    const item1 = chunk('item-1', 'Item 1', FORM.tenK)
    const item7 = chunk('item-7', 'Item 7', FORM.tenK)

    const ordered = applyRerankOrder([item1, item7], [1, 0])

    assert.equal(ordered[0]?.location, 'Item 7')
    assert.equal(ordered[1]?.location, 'Item 1')
  })

  it('when the search finds nothing, then the stored passages are returned', () => {
    const page = chunk('page-1', '1', FORM.ars)
    page.fileType = FILE_TYPE.pdf

    const ordered = orderPassages('What does the glossy report say?', FILE_TYPE.pdf, [], [page])

    assert.equal(ordered.length, 1)
    assert.equal(ordered[0]?.fileType, FILE_TYPE.pdf)
  })

  it('when a glossy search ranks another page first, then the shareholder letter is first', () => {
    const cover = pdfPage('page-1', '1', 'Annual Report 2025')
    const letter = pdfPage(
      'page-3',
      '3',
      'Dear shareholders, colleagues, customers, and partners: For Microsoft, the central question is trust.',
    )
    const later = pdfPage('page-7', '7', 'Earning trust is not a finite effort. It is an ongoing practice built on the choices we make.')

    const ordered = orderPassages('What does the glossy report say?', FILE_TYPE.pdf, [later, cover], [cover, letter, later])

    assert.equal(ordered[0]?.location, '3')
    assert.equal(ordered.some((row) => row.location === '7'), true)
  })

  it('when the printed report has no letter, then the first readable narrative page is first', () => {
    const cover = pdfPage('page-1', '1', '2026 NVIDIA Corporation Annual Review Notice of Annual Meeting Proxy Statement Form 10-K')
    const narrative = pdfPage(
      'page-2',
      '2',
      'For most of computing history, software was pre-recorded. Humans described an algorithm. Computers executed it. Now software is trained. The company writes about that change in the annual review.',
    )
    const later = pdfPage(
      'page-8',
      '8',
      'Agentic AI enters production. AI now perceives, reasons, plans, and acts across the products the company sells.',
    )

    const ordered = orderPassages('What does the glossy report say?', FILE_TYPE.pdf, [later, cover], [cover, narrative, later])

    assert.equal(ordered[0]?.location, '2')
  })
})

function pdfPage(id: string, location: string, text: string): ChunkRecord {
  return {
    id,
    companyId: 'microsoft',
    fileType: FILE_TYPE.pdf,
    form: FORM.ars,
    filingDate: '2026-10-21',
    location,
    text,
    archiveUrl: 'https://example.test/ars.pdf',
  }
}
