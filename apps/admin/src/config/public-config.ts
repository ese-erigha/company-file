/**
 * Production calls the API origin.
 * Vite dev leaves this empty, so the dev server answers /api/v1 from fixtures.
 * Set VITE_API_ORIGIN at build time to the API Worker origin.
 */
function readApiOrigin(): string {
  if (typeof import.meta.env === 'undefined') return ''
  const origin = import.meta.env.VITE_API_ORIGIN
  if (typeof origin !== 'string' || origin === '') return ''
  return origin.endsWith('/') ? origin.slice(0, -1) : origin
}

export const API_ORIGIN = readApiOrigin()
