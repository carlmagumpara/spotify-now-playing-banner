import axios from 'axios'
import type { SpotifyQueueItem, SpotifyStatus } from '../types'
import type {
  SpotifyCredentials,
  SpotifyServiceOptions,
  SpotifySnapshot
} from './types'

const TOKEN_URL = 'https://accounts.spotify.com/api/token'
const API_BASE_URL = 'https://api.spotify.com/v1'
const REQUEST_TIMEOUT = 10_000

type SpotifyImage = { url: string; width?: number; height?: number }

type SpotifyTrack = {
  name: string
  type?: string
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

/** An error from Spotify or from the credential configuration. */
export class SpotifyError extends Error {
  readonly status?: number

  constructor(message: string, status?: number) {
    super(message)
    this.name = 'SpotifyError'
    this.status = status
  }
}

let tokenCache: { value: string; expiresAt: number } | null = null
let rotatedRefreshToken: string | null = null
let tokenInFlight: Promise<string> | null = null

let statusCache: { snapshot: SpotifySnapshot; fetchedAt: number } | null = null
let statusInFlight: Promise<SpotifySnapshot | null> | null = null

/** Drop all in-memory token/status caches. Useful between tests. */
export function clearSpotifyCache(): void {
  tokenCache = null
  rotatedRefreshToken = null
  tokenInFlight = null
  statusCache = null
  statusInFlight = null
}

function readEnv(): Record<string, string | undefined> {
  const globalWithProcess = globalThis as {
    process?: { env?: Record<string, string | undefined> }
  }
  return globalWithProcess.process?.env ?? {}
}

/** Read the three Spotify credentials from `process.env`. */
export function credentialsFromEnv(
  env: Record<string, string | undefined> = readEnv()
): SpotifyCredentials | null {
  const clientId = env.SPOTIFY_CLIENT_ID
  const clientSecret = env.SPOTIFY_CLIENT_SECRET
  const refreshToken = env.SPOTIFY_REFRESH_TOKEN

  if (!clientId || !clientSecret || !refreshToken) return null
  return { clientId, clientSecret, refreshToken }
}

function resolveCredentials(options: SpotifyServiceOptions): SpotifyCredentials {
  const fromEnv = credentialsFromEnv()
  const credentials: SpotifyCredentials = {
    clientId: options.clientId ?? fromEnv?.clientId ?? '',
    clientSecret: options.clientSecret ?? fromEnv?.clientSecret ?? '',
    refreshToken: options.refreshToken ?? fromEnv?.refreshToken ?? rotatedRefreshToken ?? ''
  }

  if (!credentials.clientId || !credentials.clientSecret || !credentials.refreshToken) {
    throw new SpotifyError(
      'Missing Spotify credentials. Set SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET and SPOTIFY_REFRESH_TOKEN on the server, or pass them to createSpotifyHandler().'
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

async function getAccessToken(
  credentials: SpotifyCredentials,
  tokenUrl: string
): Promise<string> {
  const now = Date.now()
  if (tokenCache && tokenCache.expiresAt > now + 60_000) return tokenCache.value
  if (tokenInFlight) return tokenInFlight

  tokenInFlight = (async () => {
    try {
      const body = new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: credentials.refreshToken
      })

      const { data } = await axios.post<TokenResponse>(tokenUrl, body.toString(), {
        headers: {
          Authorization: `Basic ${base64(`${credentials.clientId}:${credentials.clientSecret}`)}`,
          'Content-Type': 'application/x-www-form-urlencoded'
        },
        timeout: REQUEST_TIMEOUT
      })

      if (!data.access_token) {
        throw new SpotifyError('Spotify token response did not contain an access token')
      }

      tokenCache = {
        value: data.access_token,
        expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000
      }
      if (data.refresh_token) rotatedRefreshToken = data.refresh_token
      return tokenCache.value
    } catch (error) {
      throw describeError(error, 'Could not refresh the Spotify access token')
    } finally {
      tokenInFlight = null
    }
  })()

  return tokenInFlight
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

async function getCurrentlyPlaying(
  api: ReturnType<typeof axios.create>
): Promise<CurrentlyPlayingResponse | null> {
  const response = await api.get<CurrentlyPlayingResponse>('/me/player/currently-playing', {
    params: { additional_types: 'track,episode' },
    validateStatus: (status) => status === 200 || status === 204
  })
  return response.status === 200 ? response.data : null
}

async function getNextTrack(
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

async function getLastPlayed(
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

/**
 * Fetch and normalize the current Spotify status. Results are cached in memory
 * for `cacheMs` milliseconds and de-duplicated while a request is in flight.
 */
export async function fetchSpotifyStatus(
  options: SpotifyServiceOptions = {}
): Promise<SpotifySnapshot | null> {
  const cacheMs = Math.max(0, options.cacheMs ?? 5000)
  const ageMs = statusCache ? Date.now() - statusCache.fetchedAt : 0
  if (statusCache && ageMs < cacheMs) {
    return { status: statusCache.snapshot.status, ageMs }
  }
  if (statusInFlight) return statusInFlight

  statusInFlight = (async () => {
    try {
      const credentials = resolveCredentials(options)
      const token = await getAccessToken(credentials, options.tokenUrl ?? TOKEN_URL)
      const api = axios.create({
        baseURL: options.apiBaseUrl ?? API_BASE_URL,
        timeout: REQUEST_TIMEOUT,
        headers: { Authorization: `Bearer ${token}` }
      })

      let status: SpotifyStatus | null = null
      let error: unknown = null
      try {
        const current = await getCurrentlyPlaying(api)
        if (current?.item) {
          status = toStatus(
            current.item,
            current.is_playing === true,
            typeof current.timestamp === 'number'
              ? new Date(current.timestamp).toISOString()
              : null,
            typeof current.progress_ms === 'number' ? current.progress_ms : null
          )
          if (status.playing) status.next = await getNextTrack(api)
        } else {
          status = await getLastPlayed(api)
        }
      } catch (caught) {
        error = caught
      }

      if (error) throw describeError(error, 'Could not read Spotify playback status')

      if (status) {
        statusCache = { snapshot: { status, ageMs: 0 }, fetchedAt: Date.now() }
        return { status, ageMs: 0 }
      }
      statusCache = null
      return null
    } finally {
      statusInFlight = null
    }
  })()

  return statusInFlight
}

/** Convenience helper returning just the status JSON the banner expects. */
export async function getSpotifyStatus(
  options: SpotifyServiceOptions = {}
): Promise<SpotifyStatus | null> {
  const snapshot = await fetchSpotifyStatus(options)
  return snapshot ? { ...snapshot.status, ageMs: snapshot.ageMs } : null
}
