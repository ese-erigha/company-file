import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { COMPANY_STATUS } from 'company-file-domain'

import { openMemoryDatabase } from '../open-memory.ts'
import { CompanyRepository } from './company.repository.ts'

const SEED_NAMES = [
  'Apple',
  'Microsoft',
  'Alphabet',
  'Amazon',
  'NVIDIA',
  'Meta',
  'Tesla',
  'JPMorgan',
  'Johnson & Johnson',
  'Procter & Gamble',
  'Coca-Cola',
  'PepsiCo',
  'Walmart',
  'Exxon Mobil',
  'Northern Trust',
]

describe('company repository', () => {
  it('when the migration is applied, then the fifteen seed companies exist and Apple resolves by common name', async () => {
    const companies = new CompanyRepository(openMemoryDatabase())

    const rows = await companies.listAll()
    const names = rows.map((row) => row.commonName).sort()
    assert.deepEqual(names, [...SEED_NAMES].sort())
    assert.deepEqual(await companies.listReady(), [])
    const matches = await companies.findByName('apple')
    assert.equal(matches.length, 1)
    assert.equal(matches[0]?.legalName, 'Apple Inc.')
    assert.equal(matches[0]?.status, COMPANY_STATUS.pending)
  })

  it('when the query is part of a common name, then that company matches', async () => {
    const companies = new CompanyRepository(openMemoryDatabase())

    const matches = await companies.findByName('mic')

    assert.equal(matches.length, 1)
    assert.equal(matches[0]?.commonName, 'Microsoft')
  })

  it('when the query matches no name, then the result is empty', async () => {
    const companies = new CompanyRepository(openMemoryDatabase())

    const matches = await companies.findByName('stripe')

    assert.deepEqual(matches, [])
  })

  it('when a pending company is marked ready, then the ready list includes it', async () => {
    const companies = new CompanyRepository(openMemoryDatabase())

    const pendingCompany = {
      id: 'new-filing',
      legalName: 'New Filing Inc.',
      commonName: 'New Filing',
      updatedAt: 10,
    }
    await companies.insertPending(pendingCompany)
    const readyStatus = {
      id: 'new-filing',
      status: COMPANY_STATUS.ready,
      failureReason: '',
      updatedAt: 11,
    }
    await companies.setStatus(readyStatus)

    const ready = await companies.listReady()
    assert.equal(ready.length, 1)
    assert.equal(ready[0]?.id, 'new-filing')
    assert.equal(ready[0]?.updatedAt, 11)
  })
})
