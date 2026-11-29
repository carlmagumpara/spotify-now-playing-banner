import type { SpotifyStatus } from '../types'

/** Spotify OAuth app credentials used to obtain an access token. */
export type SpotifyCredentials = {
  clientId: string
  clientSecret: string
  refreshToken: string
}

/** A status snapshot plus the age of the underlying server-side cache. */
export type SpotifySnapshot = {
  status: SpotifyStatus
  ageMs: number
}

export type SpotifyServiceOptions = Partial<SpotifyCredentials> & {
  /** How long to cache a status snapshot, in milliseconds. Defaults to 5000. */
  cacheMs?: number
  /** Override the token endpoint (useful for tests). */
  tokenUrl?: string
  /** Override the Web API base URL (useful for tests). */
  apiBaseUrl?: string
}

/** Minimal Node request shape, so `@types/node` is not required. */
export interface NodeRequestLike {
  method?: string
  url?: string
  headers?: Record<string, string | string[] | undefined>
}

/** Minimal Node response shape, so `@types/node` is not required. */
export interface NodeResponseLike {
  statusCode?: number
  setHeader(name: string, value: string | string[]): unknown
  end(body?: string): unknown
}

/**
 * Accepts either a Web `Request` (Next.js App Router, Vercel, Edge) or a Node
 * `(req, res)` pair (Next.js Pages Router, plain Node/Vercel functions).
 */
export interface SpotifyHandler {
  (request: Request): Promise<Response>
  (req: NodeRequestLike, res: NodeResponseLike): Promise<void>
}

export type SpotifyHandlerOptions = SpotifyServiceOptions & {
  /** Add permissive CORS headers so a site on another origin can poll. Defaults to true. */
  cors?: boolean
}
