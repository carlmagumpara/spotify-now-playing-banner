import type { SpotifyCredentials } from '../types'
import type { SpotifyApiOptions } from '../spotify'

export type { SpotifyCredentials } from '../types'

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

export type SpotifyHandlerOptions = SpotifyCredentials &
  SpotifyApiOptions & {
    /** Add permissive CORS headers so another origin can poll. Defaults to true. */
    cors?: boolean
  }
