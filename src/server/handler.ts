import { fetchSpotifyStatus, SpotifyError } from './spotify'
import type {
  NodeRequestLike,
  NodeResponseLike,
  SpotifyHandler,
  SpotifyHandlerOptions
} from './types'

function responseHeaders(cors: boolean): Record<string, string> {
  return {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...(cors
      ? {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type'
        }
      : {})
  }
}

function sendNode(
  res: NodeResponseLike,
  statusCode: number,
  body: unknown,
  cors: boolean
): void {
  res.statusCode = statusCode
  for (const [name, value] of Object.entries(responseHeaders(cors))) {
    res.setHeader(name, value)
  }
  res.end(body === undefined ? undefined : JSON.stringify(body))
}

/**
 * Create a read-only Spotify status endpoint that reads credentials from the
 * server environment. The returned function works as either:
 *
 * - a Web handler: `export const GET = createSpotifyHandler()`
 * - a Node handler: `export default createSpotifyHandler()` in `api/spotify.mjs`
 *
 * Responses include the optional `ageMs` field so the banner can keep progress
 * accurate when a snapshot comes from the in-memory cache.
 */
export function createSpotifyHandler(options: SpotifyHandlerOptions = {}): SpotifyHandler {
  const cors = options.cors !== false

  return (async (
    requestOrReq: Request | NodeRequestLike,
    res?: NodeResponseLike
  ): Promise<Response | void> => {
    const isNodeStyle = res != null
    const method = isNodeStyle
      ? (requestOrReq as NodeRequestLike).method ?? 'GET'
      : (requestOrReq as Request).method

    if (method === 'OPTIONS') {
      if (isNodeStyle) return sendNode(res!, 204, undefined, cors)
      return new Response(null, { status: 204, headers: responseHeaders(cors) })
    }

    if (method !== 'GET' && method != null) {
      const body = { error: 'Method not allowed' }
      if (isNodeStyle) return sendNode(res!, 405, body, cors)
      return new Response(JSON.stringify(body), {
        status: 405,
        headers: responseHeaders(cors)
      })
    }

    try {
      const snapshot = await fetchSpotifyStatus(options)
      const body = snapshot ? { ...snapshot.status, ageMs: snapshot.ageMs } : null
      if (isNodeStyle) return sendNode(res!, 200, body, cors)
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: responseHeaders(cors)
      })
    } catch (error) {
      const message = error instanceof SpotifyError
        ? error.message
        : 'Unable to fetch Spotify status'
      const statusCode = error instanceof SpotifyError && error.status === 401 ? 502 : 500
      const body = { error: message }
      if (isNodeStyle) return sendNode(res!, statusCode, body, cors)
      return new Response(JSON.stringify(body), {
        status: statusCode,
        headers: responseHeaders(cors)
      })
    }
  }) as SpotifyHandler
}
