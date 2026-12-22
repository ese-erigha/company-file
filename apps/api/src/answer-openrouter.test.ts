import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { ANSWER_MODEL_ID } from 'company-file-domain'

import { writeAnswerWithOpenRouter, writerFromKey } from './answer-openrouter.ts'

describe('openrouter answers', () => {
  it('when a sentence is requested, then the call uses the answer model with thinking off', async () => {
    let model = ''
    let temperature = -1
    let effort = ''
    let url = ''
    const fetchImpl: typeof fetch = async (input, init) => {
      url = String(input)
      const body = JSON.parse(String(init?.body)) as {
        model: string
        temperature: number
        reasoning: { effort: string }
      }
      model = body.model
      temperature = body.temperature
      effort = body.reasoning.effort
      const chatBody = {
        choices: [{ message: { content: 'Revenue for 2024 was 391035000000 USD.' } }],
        usage: { prompt_tokens: 11, completion_tokens: 7 },
      }
      return Response.json(chatBody)
    }

    const writeInput = {
      question: 'How much did they take in last year?',
      draft: 'Revenue for 2024-09-28 was 391035000000 USD.',
      passages: ['391035000000'],
      apiKey: 'test-key',
      fetchImpl,
    }
    const written = await writeAnswerWithOpenRouter(writeInput)

    assert.equal(model, ANSWER_MODEL_ID)
    assert.equal(temperature, 0)
    assert.equal(effort, 'none')
    assert.equal(url, 'https://openrouter.ai/api/v1/chat/completions')
    assert.equal(written.sentence, 'Revenue for 2024 was 391035000000 USD.')
    assert.equal(written.inputTokens, 11)
    assert.equal(written.outputTokens, 7)
  })

  it('when the answer key is missing, then the writer throws', async () => {
    const fetchImpl: typeof fetch = async () => {
      throw new Error('fetch was called')
    }
    const writer = writerFromKey('', fetchImpl)
    const request = { question: 'revenue', draft: '1', passages: ['1'] }

    await assert.rejects(() => writer.write(request), /OPENROUTER_API_KEY is required/)
  })
})
