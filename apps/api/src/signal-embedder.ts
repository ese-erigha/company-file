import type { EmbeddingInputType } from 'company-file-domain'
import type { Embedder } from 'db'

/** A stand-in embedder for tests and for a worker that has no embeddings key. */
export const signalEmbedder: Embedder = async (text: string, _inputType: EmbeddingInputType) => {
  const lower = text.toLowerCase()
  let figure = 0
  let html = 0
  let pdf = 0
  let graph = 0
  let other = 0
  if (
    lower.includes('take in') ||
    lower.includes('bring in') ||
    lower.includes('revenue') ||
    lower.includes('cash') ||
    lower.includes('compensation')
  ) {
    figure += 2
  }
  if (lower.includes('risk') || lower.includes('business') || lower.includes('management')) {
    html += 2
  }
  if (lower.includes('glossy') || lower.includes('annual report')) {
    pdf += 2
  }
  if (lower.includes('item 1') && lower.includes('item 1a')) graph += 3
  if (lower.includes('item 1') && (lower.includes('glossy') || lower.includes('annual report'))) graph += 3
  if (figure === 0 && html === 0 && pdf === 0 && graph === 0) other = 1
  return [figure, html, pdf, graph, other]
}
