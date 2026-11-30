import type { SpotifyStatus } from 'spotify-now-playing-banner'

/** Shown immediately, before the first response from the live endpoint. */
export const fixtureStatus: SpotifyStatus = {
  playing: true,
  track: 'How Do You Sleep? - Radio Edit Remix',
  artist: 'Jesse McCartney, Ludacris',
  album: 'Departure - Recharged',
  image: 'https://i.scdn.co/image/ab67616d0000b27340cf6d7e6353abac2fb22b7c',
  url: 'https://open.spotify.com/track/3jkdQNkDTxxXtjSO4l0o1H',
  playedAt: '2026-11-30T02:37:59.371Z',
  progressMs: 42000,
  durationMs: 208333,
  next: {
    track: 'Binibini',
    artist: 'Zack Tabudlo',
    album: 'Binibini',
    image: 'https://i.scdn.co/image/ab67616d0000b27316597b9b39bb83ede8504efa',
    url: 'https://open.spotify.com/track/2X5AFygz5SDYlXagyPw8kX'
  }
}
