/**
 * Production calls the API Worker.
 * Vite dev leaves this empty, so the dev server answers /api/v1 from fixtures.
 */
const STAGING_API_ORIGIN = 'https://company-file-staging-api.ese-erigha.workers.dev'

function isDev(): boolean {
  return typeof import.meta.env !== 'undefined' && import.meta.env.DEV === true
}

export const API_ORIGIN = isDev() ? '' : STAGING_API_ORIGIN
