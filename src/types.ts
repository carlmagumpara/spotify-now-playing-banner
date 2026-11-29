/** A track (or podcast episode) in the playback queue. */
export type SpotifyQueueItem = {
  track: string
  artist: string
  album?: string
  image: string
  url: string
}

/** The response returned by the Spotify status endpoint this component polls. */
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
   * URL of the status endpoint. Defaults to `/api/spotify`, which is served by
   * the bundled `createSpotifyHandler()`. You normally don't need to set this.
   */
  endpoint?: string
  /** Data to render before the first poll succeeds. */
  initialStatus?: SpotifyStatus | null
  /** Polling interval in milliseconds. Set to 0 to disable polling. Defaults to 3000. */
  pollIntervalMs?: number
  /** Extra class names applied to the root element. */
  className?: string
}
