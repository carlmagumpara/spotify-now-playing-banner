import type { SpotifyCredentials, SpotifyQueueItem, SpotifyStatus } from './types'

const TOKEN_URL = 'https://accounts.spotify.com/api/token'
const API_BASE_URL = 'https://api.spotify.com/v1'
const REQUEST_TIMEOUT = 10_000

type SpotifyImage = { url: string; width?: number; height?: number }

type SpotifyTrack = {
  name: string
  duration_ms?: number
  external_urls?: { spotify?: string }
  artists?: Array<{ name: string }>
  album?: { name?: string; images?: SpotifyImage[] }
  show?: { name?: string; images?: SpotifyImage[] }
  images?: SpotifyImage[]
}

type TokenResponse = { access_token: string; expires_in?: number; refresh_token?: string }
type CurrentlyPlayingResponse = {
  is_playing?: boolean
  progress_ms?: number | null
  timestamp?: number
  item?: SpotifyTrack | null
}
type QueueResponse = { items?: SpotifyTrack[] }
type RecentlyPlayedResponse = {
  items?: Array<{ played_at?: string; track?: SpotifyTrack }>
}
type ErrorResponse = { error?: { message?: string } | string; error_description?: string }

/** An error from Spotify or from invalid credential input. */
export class SpotifyError extends Error {
  readonly status?: number

  constructor(message: string, status?: number) {
    super(message)
    this.name = 'SpotifyError'
    this.status = status
  }
}

/** Internal: a non-2xx HTTP response, carrying the parsed error body. */
class HttpError extends Error {
  readonly status: number
  readonly data: unknown

  constructor(status: number, data: unknown) {
    super(`HTTP ${status}`)
    this.name = 'HttpError'
    this.status = status
    this.data = data
  }
}

/** A status snapshot plus the age of the API's cached copy. */
export type SpotifySnapshot = {
  status: SpotifyStatus
  ageMs: number
}

export type SpotifyApiOptions = {
  /** Cache lifetime in milliseconds. Defaults to 5000. */
  cacheMs?: number
  /** Override the token endpoint (useful for tests). */
  tokenUrl?: string
  /** Override the Web API base URL (useful for tests). */
  apiBaseUrl?: string
}

function assertCredentials(credentials: SpotifyCredentials | undefined): SpotifyCredentials {
  if (!credentials?.clientId || !credentials.clientSecret || !credentials.refreshToken) {
    throw new SpotifyError(
      'Spotify credentials are missing. Pass clientId, clientSecret and refreshToken to createSpotifyApi() or to <SpotifyBanner credentials={...}>.'
    )
  }
  return credentials
}

function base64(input: string): string {
  if (typeof btoa === 'function') return btoa(input)
  const globalWithBuffer = globalThis as {
    Buffer?: { from(value: string, encoding: string): { toString(encoding: string): string } }
  }
  return globalWithBuffer.Buffer?.from(input, 'utf8').toString('base64') ?? ''
}

function describeError(error: unknown, fallback: string): SpotifyError {
  if (error instanceof SpotifyError) return error
  if (error instanceof HttpError) {
    const status = error.status
    const body = error.data as ErrorResponse | null
    const detail = (typeof body?.error === 'object' ? body.error?.message : body?.error)
      ?? body?.error_description
    const message = status === 401 || status === 403
      ? 'Spotify rejected the credentials or refresh token'
      : (detail ?? error.message)
    return new SpotifyError(`${fallback}: ${message}`, status)
  }
  return new SpotifyError(
    `${fallback}: ${error instanceof Error ? error.message : 'unknown error'}`
  )
}

async function parseBody(response: Response): Promise<unknown> {
  const text = await response.text()
  if (!text) return null
  try {
    return JSON.parse(text) as unknown
  } catch {
    return text
  }
}

/** JSON request with a fixed timeout; throws HttpError for non-2xx responses. */
async function requestJson<T>(
  url: string,
  init: RequestInit = {}
): Promise<{ status: number; data: T | null }> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT)
  try {
    const response = await fetch(url, { ...init, signal: controller.signal })
    const data = (await parseBody(response)) as T | null
    if (!response.ok) throw new HttpError(response.status, data)
    return { status: response.status, data }
  } finally {
    clearTimeout(timeout)
  }
}

function apiUrl(base: string, path: string): string {
  return `${base.replace(/\/+$/, '')}${path}`
}

function artistOf(track: SpotifyTrack): string {
  return (track.artists ?? []).map((artist) => artist.name).filter(Boolean).join(', ')
}

function imageOf(track: SpotifyTrack): string {
  const images = track.album?.images ?? track.show?.images ?? track.images ?? []
  const largest = [...images].sort((a, b) => (b.width ?? 0) - (a.width ?? 0))[0]
  return largest?.url ?? ''
}

function albumOf(track: SpotifyTrack): string {
  return track.album?.name ?? track.show?.name ?? ''
}

function urlOf(track: SpotifyTrack): string {
  return track.external_urls?.spotify ?? ''
}

function toStatus(
  track: SpotifyTrack,
  playing: boolean,
  playedAt: string | null,
  progressMs: number | null = null
): SpotifyStatus {
  return {
    playing,
    track: track.name,
    artist: artistOf(track),
    album: albumOf(track),
    image: imageOf(track),
    url: urlOf(track),
    playedAt,
    progressMs,
    durationMs: typeof track.duration_ms === 'number' ? track.duration_ms : null,
    next: null
  }
}

function toQueueItem(track: SpotifyTrack | undefined): SpotifyQueueItem | null {
  if (!track?.name) return null
  return {
    track: track.name,
    artist: artistOf(track),
    album: albumOf(track) || undefined,
    image: imageOf(track),
    url: urlOf(track)
  }
}

/**
 * A credential-bound Spotify client. Each instance keeps its own token and
 * status caches, so different credentials never share state.
 */
export class SpotifyApi {
  private readonly credentials: SpotifyCredentials
  private readonly options: SpotifyApiOptions

  private tokenCache: { value: string; expiresAt: number } | null = null
  private rotatedRefreshToken: string | null = null
  private tokenInFlight: Promise<string> | null = null

  private statusCache: { snapshot: SpotifySnapshot; fetchedAt: number } | null = null
  private statusInFlight: Promise<SpotifySnapshot | null> | null = null

  constructor(credentials: SpotifyCredentials, options: SpotifyApiOptions = {}) {
    this.credentials = { ...assertCredentials(credentials) }
    this.options = options
  }

  /** Discard this instance's cached token and status. */
  clearCache(): void {
    this.tokenCache = null
    this.rotatedRefreshToken = null
    this.tokenInFlight = null
    this.statusCache = null
    this.statusInFlight = null
  }

  private async getAccessToken(): Promise<string> {
    const now = Date.now()
    if (this.tokenCache && this.tokenCache.expiresAt > now + 60_000) {
      return this.tokenCache.value
    }
    if (this.tokenInFlight) return this.tokenInFlight

    this.tokenInFlight = (async () => {
      try {
        const body = new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token: this.rotatedRefreshToken ?? this.credentials.refreshToken
        })

        const { data } = await requestJson<TokenResponse>(
          this.options.tokenUrl ?? TOKEN_URL,
          {
            method: 'POST',
            headers: {
              Authorization: `Basic ${base64(`${this.credentials.clientId}:${this.credentials.clientSecret}`)}`,
              'Content-Type': 'application/x-www-form-urlencoded'
            },
            body: body.toString()
          }
        )

        if (!data?.access_token) {
          throw new SpotifyError('Spotify token response did not contain an access token')
        }

        this.tokenCache = {
          value: data.access_token,
          expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000
        }
        if (data.refresh_token) this.rotatedRefreshToken = data.refresh_token
        return this.tokenCache.value
      } catch (error) {
        throw describeError(error, 'Could not refresh the Spotify access token')
      } finally {
        this.tokenInFlight = null
      }
    })()

    return this.tokenInFlight
  }

  private async getCurrentlyPlaying(
    base: string,
    headers: Record<string, string>
  ): Promise<CurrentlyPlayingResponse | null> {
    const query = new URLSearchParams({ additional_types: 'track,episode' })
    const { status, data } = await requestJson<CurrentlyPlayingResponse>(
      apiUrl(base, `/me/player/currently-playing?${query}`),
      { headers }
    )
    // Spotify returns 204 when nothing is playing.
    return status === 200 ? data : null
  }

  private async getNextTrack(
    base: string,
    headers: Record<string, string>
  ): Promise<SpotifyQueueItem | null> {
    try {
      const { data } = await requestJson<QueueResponse>(apiUrl(base, '/me/player/queue'), {
        headers
      })
      return toQueueItem(data?.items?.[0])
    } catch {
      // The queue is optional; a banner without "up next" is still useful.
      return null
    }
  }

  private async getLastPlayed(
    base: string,
    headers: Record<string, string>
  ): Promise<SpotifyStatus | null> {
    try {
      const { data } = await requestJson<RecentlyPlayedResponse>(
        apiUrl(base, '/me/player/recently-played?limit=1'),
        { headers }
      )
      const entry = data?.items?.[0]
      if (!entry?.track) return null
      return toStatus(entry.track, false, entry.played_at ?? null)
    } catch {
      return null
    }
  }

  /** Fetch a status snapshot, reusing a fresh cached snapshot when available. */
  async getSnapshot(): Promise<SpotifySnapshot | null> {
    const cacheMs = Math.max(0, this.options.cacheMs ?? 5000)
    const ageMs = this.statusCache ? Date.now() - this.statusCache.fetchedAt : 0
    if (this.statusCache && ageMs < cacheMs) {
      return { status: this.statusCache.snapshot.status, ageMs }
    }
    if (this.statusInFlight) return this.statusInFlight

    this.statusInFlight = (async () => {
      try {
        const token = await this.getAccessToken()
        const base = this.options.apiBaseUrl ?? API_BASE_URL
        const authHeaders = { Authorization: `Bearer ${token}` }

        let status: SpotifyStatus | null = null
        let error: unknown = null
        try {
          const current = await this.getCurrentlyPlaying(base, authHeaders)
          if (current?.item) {
            status = toStatus(
              current.item,
              current.is_playing === true,
              typeof current.timestamp === 'number'
                ? new Date(current.timestamp).toISOString()
                : null,
              typeof current.progress_ms === 'number' ? current.progress_ms : null
            )
            if (status.playing) status.next = await this.getNextTrack(base, authHeaders)
          } else {
            status = await this.getLastPlayed(base, authHeaders)
          }
        } catch (caught) {
          error = caught
        }

        if (error) throw describeError(error, 'Could not read Spotify playback status')

        if (status) {
          this.statusCache = { snapshot: { status, ageMs: 0 }, fetchedAt: Date.now() }
          return { status, ageMs: 0 }
        }
        this.statusCache = null
        return null
      } finally {
        this.statusInFlight = null
      }
    })()

    return this.statusInFlight
  }

  /** Fetch just the status JSON (including `ageMs`) the banner expects. */
  async getStatus(): Promise<SpotifyStatus | null> {
    const snapshot = await this.getSnapshot()
    return snapshot ? { ...snapshot.status, ageMs: snapshot.ageMs } : null
  }
}

/** Create a credential-bound Spotify client. */
export function createSpotifyApi(
  credentials: SpotifyCredentials,
  options: SpotifyApiOptions = {}
): SpotifyApi {
  return new SpotifyApi(credentials, options)
}

/** One-off snapshot fetch. Use `createSpotifyApi` to keep the cache between calls. */
export async function fetchSpotifyStatus(
  credentials: SpotifyCredentials,
  options: SpotifyApiOptions = {}
): Promise<SpotifySnapshot | null> {
  return createSpotifyApi(credentials, options).getSnapshot()
}

/** One-off status fetch. Use `createSpotifyApi` to keep the cache between calls. */
export async function getSpotifyStatus(
  credentials: SpotifyCredentials,
  options: SpotifyApiOptions = {}
): Promise<SpotifyStatus | null> {
  return createSpotifyApi(credentials, options).getStatus()
}
