import {
  EMBEDDING_INPUT_TYPE,
  PHASE_ONE_ROUTES,
  ROUTE,
  ROUTE_EXAMPLES,
  ROUTE_MIN_SIMILARITY,
  type Route,
} from 'company-file-domain'
import type { Embedder } from 'db'

export async function routeQuestion(question: string, embed: Embedder): Promise<Route> {
  const questionVector = await embed(question, EMBEDDING_INPUT_TYPE.query)
  let bestRoute: Route = ROUTE.refuse
  let bestScore = -1
  for (const route of PHASE_ONE_ROUTES) {
    const score = await bestExampleScore(questionVector, ROUTE_EXAMPLES[route], embed)
    if (score > bestScore) {
      bestScore = score
      bestRoute = route
    }
  }
  if (ROUTE_MIN_SIMILARITY !== null && bestScore < ROUTE_MIN_SIMILARITY) return ROUTE.refuse
  return bestRoute
}

async function bestExampleScore(
  questionVector: number[],
  examples: readonly string[],
  embed: Embedder,
): Promise<number> {
  let best = -1
  for (const example of examples) {
    const vector = await embed(example, EMBEDDING_INPUT_TYPE.document)
    const score = cosine(questionVector, vector)
    if (score > best) best = score
  }
  return best
}

function cosine(left: number[], right: number[]): number {
  const length = Math.max(left.length, right.length)
  let dot = 0
  let leftSquare = 0
  let rightSquare = 0
  for (let index = 0; index < length; index += 1) {
    const leftValue = left[index] ?? 0
    const rightValue = right[index] ?? 0
    dot += leftValue * rightValue
    leftSquare += leftValue * leftValue
    rightSquare += rightValue * rightValue
  }
  if (leftSquare === 0 || rightSquare === 0) return 0
  return dot / Math.sqrt(leftSquare * rightSquare)
}
