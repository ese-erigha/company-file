const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8' }

export function jsonResponse(status: number, body: unknown): Response {
  const payload = JSON.stringify(body)
  const init = { status, headers: JSON_HEADERS }
  return new Response(payload, init)
}

export function errorResponse(status: number, code: string, message: string): Response {
  const body = { error: { code, message } }
  return jsonResponse(status, body)
}
