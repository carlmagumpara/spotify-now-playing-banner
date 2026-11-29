/** Spotify OAuth app credentials. */
export type SpotifyCredentials = {
  clientId: string
  clientSecret: string
  refreshToken: string
}

/** A track (or podcast episode) in the playback queue. */
export type SpotifyQueueItem = {
  track: string
  artist: string
  album?: string
  image: string
  url: string
}

/** The status JSON returned by the Spotify status endpoint or API helper. */
export type SpotifyStatus = {
  playing: boolean
  track: string
  artist: string
  album: string
  image: string
  url: string
  playedAt: string | null
  progressMs?: number | null
  durationMs?: number | null
  next?: SpotifyQueueItem | null
  /** Age of the server-side snapshot in milliseconds. */
  ageMs?: number
}

export type SpotifyBannerProps = {
  /**
   * Spotify credentials for direct, in-browser calls to the Spotify API.
   * WARNING: anything in client props is public — anyone can read these
   * values. Prefer the server handler for real applications.
   */
  credentials?: SpotifyCredentials
  /** Shorthand for `credentials.clientId`. */
  clientId?: string
  /** Shorthand for `credentials.clientSecret`. */
  clientSecret?: string
  /** Shorthand for `credentials.refreshToken`. */
  refreshToken?: string
  /**
   * URL of the status endpoint. Defaults to `/api/spotify`. Used only when no
   * credentials are passed. Not needed when using the bundled handler.
   */
  endpoint?: string
  /** Data to render before the first poll succeeds. */
  initialStatus?: SpotifyStatus | null
  /** Polling interval in milliseconds. Set to 0 to disable polling. Defaults to 3000. */
  pollIntervalMs?: number
  /** Extra class names applied to the root element. */
  className?: string
}
