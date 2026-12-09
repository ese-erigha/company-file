import { Hono } from 'hono'

import { publishedScores } from './published-scores.ts'

export function evalsController(): Hono {
  const routes = new Hono()

  routes.get('/', (c) => {
    const body = publishedScores()
    return c.json(body)
  })

  return routes
}
