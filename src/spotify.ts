import axios from 'axios'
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
type ErrorResponse = { error?: { message?: string } }

/** An error from Spotify or from invalid credential input. */
export class SpotifyError extends Error {
  readonly status?: number

  constructor(message: string, status?: number) {
    super(message)
    this.name = 'SpotifyError'
    this.status = status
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
  if (axios.isAxiosError(error)) {
    const status = error.response?.status
    const detail = (error.response?.data as ErrorResponse | undefined)?.error?.message
    const message = status === 401 || status === 403
      ? 'Spotify rejected the credentials or refresh token'
      : (detail ?? error.message)
    return new SpotifyError(`${fallback}: ${message}`, status)
  }
  return new SpotifyError(
    `${fallback}: ${error instanceof Error ? error.message : 'unknown error'}`
  )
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

        const { data } = await axios.post<TokenResponse>(
          this.options.tokenUrl ?? TOKEN_URL,
          body.toString(),
          {
            headers: {
              Authorization: `Basic ${base64(`${this.credentials.clientId}:${this.credentials.clientSecret}`)}`,
              'Content-Type': 'application/x-www-form-urlencoded'
            },
            timeout: REQUEST_TIMEOUT
          }
        )

        if (!data.access_token) {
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
    api: ReturnType<typeof axios.create>
  ): Promise<CurrentlyPlayingResponse | null> {
    const response = await api.get<CurrentlyPlayingResponse>('/me/player/currently-playing', {
      params: { additional_types: 'track,episode' },
      validateStatus: (status) => status === 200 || status === 204
    })
    return response.status === 200 ? response.data : null
  }

  private async getNextTrack(
    api: ReturnType<typeof axios.create>
  ): Promise<SpotifyQueueItem | null> {
    try {
      const { data } = await api.get<QueueResponse>('/me/player/queue')
      return toQueueItem(data.items?.[0])
    } catch {
      // The queue is optional; a banner without "up next" is still useful.
      return null
    }
  }

  private async getLastPlayed(
    api: ReturnType<typeof axios.create>
  ): Promise<SpotifyStatus | null> {
    try {
      const { data } = await api.get<RecentlyPlayedResponse>('/me/player/recently-played', {
        params: { limit: 1 }
      })
      const entry = data.items?.[0]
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
        const api = axios.create({
          baseURL: this.options.apiBaseUrl ?? API_BASE_URL,
          timeout: REQUEST_TIMEOUT,
          headers: { Authorization: `Bearer ${token}` }
        })

        let status: SpotifyStatus | null = null
        let error: unknown = null
        try {
          const current = await this.getCurrentlyPlaying(api)
          if (current?.item) {
            status = toStatus(
              current.item,
              current.is_playing === true,
              typeof current.timestamp === 'number'
                ? new Date(current.timestamp).toISOString()
                : null,
              typeof current.progress_ms === 'number' ? current.progress_ms : null
            )
            if (status.playing) status.next = await this.getNextTrack(api)
          } else {
            status = await this.getLastPlayed(api)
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
