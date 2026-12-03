// Minimal API client with its own cookie jar: session cookie + XSRF-TOKEN → X-XSRF-TOKEN (docs/API.md).
import { API_BASE } from './local.ts'

export interface ApiResponse<T = unknown> {
  status: number
  headers: Headers
  body: T
}

export class ApiError extends Error {
  readonly method: string
  readonly path: string
  readonly response: ApiResponse

  constructor(method: string, path: string, response: ApiResponse) {
    super(`${method} ${path} → ${response.status} ${JSON.stringify(response.body)}`)
    this.method = method
    this.path = path
    this.response = response
  }
}

export class ApiClient {
  private readonly cookies = new Map<string, string>()
  private readonly base: string
  username: string | null = null

  constructor(base = API_BASE) {
    this.base = base
  }

  private store(headers: Headers): void {
    for (const line of headers.getSetCookie()) {
      const [pair, ...attrs] = line.split(';')
      const eq = pair!.indexOf('=')
      const name = pair!.slice(0, eq).trim()
      const value = pair!.slice(eq + 1).trim()
      const expired = attrs.some((a) => /^\s*max-age=0\s*$/i.test(a))
      if (expired || value === '') this.cookies.delete(name)
      else this.cookies.set(name, value)
    }
  }

  /** Sends a request; never throws on HTTP errors (use `call` for that). */
  async raw<T = unknown>(method: string, path: string, body?: unknown): Promise<ApiResponse<T>> {
    const mutating = method !== 'GET' && method !== 'HEAD'
    if (mutating && !this.cookies.has('XSRF-TOKEN')) await this.raw('GET', '/api/auth/me')
    const headers: Record<string, string> = { Accept: 'application/json' }
    if (this.cookies.size) {
      headers.Cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ')
    }
    if (mutating) headers['X-XSRF-TOKEN'] = decodeURIComponent(this.cookies.get('XSRF-TOKEN') ?? '')
    if (body !== undefined) headers['Content-Type'] = 'application/json'
    const res = await fetch(this.base + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      redirect: 'manual',
    })
    this.store(res.headers)
    const text = await res.text()
    let parsed: unknown = text
    try {
      parsed = text ? JSON.parse(text) : null
    } catch {
      /* keep text */
    }
    return { status: res.status, headers: res.headers, body: parsed as T }
  }

  /** Sends a request and throws unless the status is 2xx. */
  async call<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await this.raw<T>(method, path, body)
    if (res.status < 200 || res.status >= 300) throw new ApiError(method, path, res as ApiResponse)
    return res.body
  }

  /** Cookie header of this client's jar (for streaming requests made outside `raw`). Never written to evidence. */
  cookieHeader(): string {
    return [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; ')
  }

  async signIn(username: string, password: string): Promise<void> {
    await this.call('POST', '/api/auth/signin', { username, password })
    this.username = username
  }
}
