/**
 * Minimal JSON client for the same-origin `/api` (INF-04). Every non-2xx response is turned into an
 * {@link ApiError} carrying the server's common error body `{ code, message }` (11장).
 *
 * CSRF (SEC-03): the server hands out an `XSRF-TOKEN` cookie; state-changing requests send it back
 * as the `X-XSRF-TOKEN` header. If the token was rotated meanwhile (`403 CSRF_INVALID`), the client
 * fetches a fresh one and retries the request once.
 */
export interface ApiErrorBody {
  code: string
  message: string
  errors?: { field: string; message: string }[]
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly fieldErrors: { field: string; message: string }[]

  constructor(status: number, body: ApiErrorBody) {
    super(body.message)
    this.name = 'ApiError'
    this.status = status
    this.code = body.code
    this.fieldErrors = body.errors ?? []
  }
}

const NETWORK_ERROR: ApiErrorBody = {
  code: 'NETWORK_ERROR',
  message: 'Could not reach the server. Check your connection and try again.',
}

export const CSRF_COOKIE = 'XSRF-TOKEN'
export const CSRF_HEADER = 'X-XSRF-TOKEN'
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

export interface RequestOptions {
  query?: Record<string, string | number | boolean | null | undefined>
  body?: unknown
  signal?: AbortSignal
  headers?: Record<string, string>
}

type UnauthorizedListener = () => void
const unauthorizedListeners = new Set<UnauthorizedListener>()

/**
 * Called when a request fails with `401 UNAUTHORIZED` (the session ended, e.g. after a password reset
 * on another device). Returns a function that removes the listener.
 */
export function onUnauthorized(listener: UnauthorizedListener): () => void {
  unauthorizedListeners.add(listener)
  return () => unauthorizedListeners.delete(listener)
}

export function readCookie(name: string): string | null {
  for (const part of document.cookie.split(';')) {
    const [key, ...rest] = part.trim().split('=')
    if (key === name) return decodeURIComponent(rest.join('='))
  }
  return null
}

function buildUrl(path: string, query?: RequestOptions['query']): string {
  const url = new URL(path.startsWith('/api') ? path : `/api${path}`, window.location.origin)
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== '')
      url.searchParams.set(key, String(value))
  }
  return url.pathname + url.search
}

async function send(method: string, path: string, options: RequestOptions): Promise<Response> {
  const headers: Record<string, string> = { Accept: 'application/json', ...options.headers }
  let body: BodyInit | undefined
  if (options.body instanceof FormData) {
    body = options.body
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(options.body)
  }
  if (!SAFE_METHODS.has(method)) {
    const token = readCookie(CSRF_COOKIE)
    if (token) headers[CSRF_HEADER] = token
  }

  try {
    return await fetch(buildUrl(path, options.query), {
      method,
      headers,
      body,
      signal: options.signal,
      credentials: 'same-origin',
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new ApiError(0, NETWORK_ERROR)
  }
}

async function readError(response: Response): Promise<ApiError> {
  let errorBody: ApiErrorBody = {
    code: 'UNKNOWN',
    message: 'Something went wrong. Please try again.',
  }
  try {
    const parsed = (await response.json()) as Partial<ApiErrorBody>
    if (parsed && typeof parsed.code === 'string')
      errorBody = { ...errorBody, ...parsed } as ApiErrorBody
  } catch {
    // Non-JSON error (e.g. proxy error page): keep the generic message.
  }
  return new ApiError(response.status, errorBody)
}

export async function request<T>(
  method: string,
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  let response = await send(method, path, options)
  let error = response.ok ? null : await readError(response)

  if (error?.code === 'CSRF_INVALID') {
    // Any GET hands out a fresh token cookie; then try once more.
    await send('GET', '/auth/me', {})
    response = await send(method, path, options)
    error = response.ok ? null : await readError(response)
  }

  if (error) {
    if (error.status === 401 && error.code === 'UNAUTHORIZED') {
      unauthorizedListeners.forEach((listener) => listener())
    }
    throw error
  }

  if (response.status === 204) return undefined as T
  const text = await response.text()
  return (text ? JSON.parse(text) : undefined) as T
}

export const api = {
  get: <T>(path: string, options?: RequestOptions) => request<T>('GET', path, options),
  post: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>('POST', path, { ...options, body }),
  put: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>('PUT', path, { ...options, body }),
  patch: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    request<T>('PATCH', path, { ...options, body }),
  delete: <T>(path: string, options?: RequestOptions) => request<T>('DELETE', path, options),
}
