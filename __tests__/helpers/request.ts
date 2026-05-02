type Json = Record<string, unknown> | unknown[] | null

export function makeRequest(
  method: string,
  url: string,
  init: { headers?: Record<string, string>; body?: Json } = {},
): Request {
  const headers: Record<string, string> = { ...(init.headers ?? {}) }
  let body: BodyInit | undefined
  if (init.body !== undefined) {
    body = JSON.stringify(init.body)
    headers['Content-Type'] = 'application/json'
  }
  return new Request(url, { method, headers, body })
}

export async function readJson<T = unknown>(res: Response): Promise<T> {
  const text = await res.text()
  if (!text) return null as T
  return JSON.parse(text) as T
}
