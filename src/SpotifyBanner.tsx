import { useEffect, useMemo, useState } from 'react'
import { createSpotifyApi } from './spotify'
import type { SpotifyBannerProps, SpotifyCredentials, SpotifyStatus } from './types'

type ProgressAnchor = {
  progressMs: number
  at: number
  key: string
}

function trackKey(status: SpotifyStatus) {
  return `${status.track}|${status.playedAt ?? ''}`
}

function formatTime(ms: number) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

/**
 * Shows the current (or most recent) Spotify track. Pass `credentials` to
 * call Spotify directly, or rely on the bundled server handler at
 * `/api/spotify` by omitting them.
 *
 * WARNING: credentials passed to a client component are public. Prefer the
 * server handler for real applications.
 *
 * Styling comes from `spotify-now-playing-banner/styles.css`.
 */
export function SpotifyBanner({
  credentials,
  clientId,
  clientSecret,
  refreshToken,
  endpoint = '/api/spotify',
  initialStatus = null,
  pollIntervalMs = 3000,
  className
}: SpotifyBannerProps) {
  const resolvedCredentials = useMemo<SpotifyCredentials | null>(
    () => credentials
      ?? (clientId && clientSecret && refreshToken
        ? { clientId, clientSecret, refreshToken }
        : null),
    [
      credentials?.clientId,
      credentials?.clientSecret,
      credentials?.refreshToken,
      clientId,
      clientSecret,
      refreshToken
    ]
  )

  const api = useMemo(
    () => (resolvedCredentials ? createSpotifyApi(resolvedCredentials) : null),
    [resolvedCredentials]
  )

  const [status, setStatus] = useState<SpotifyStatus | null>(initialStatus)
  const [anchor, setAnchor] = useState<ProgressAnchor | null>(null)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (pollIntervalMs <= 0) return

    let mounted = true
    let latestRequest = 0

    const refresh = async () => {
      const requestId = ++latestRequest
      try {
        const live = api
          ? await api.getStatus()
          : await (async () => {
              const response = await fetch(endpoint, { cache: 'no-store' })
              if (!response.ok) return null
              return (await response.json()) as SpotifyStatus | null
            })()
        if (!mounted || requestId !== latestRequest || !live?.track) return

        const at = Date.now()
        const ageMs = Number.isFinite(live.ageMs) ? Math.max(0, live.ageMs!) : 0
        const snapshotAt = at - ageMs
        const nextAnchor: ProgressAnchor | null =
          typeof live.progressMs === 'number'
            ? { progressMs: live.progressMs, at: snapshotAt, key: trackKey(live) }
            : null

        setStatus(live)
        setNow(at)
        setAnchor((prev) => {
          if (!nextAnchor) return null
          if (!prev || prev.key !== nextAnchor.key) return nextAnchor

          // A cached snapshot already includes its age, so it should agree with
          // the locally projected position. Keep the smoother local anchor
          // unless there's a real jump (seek, resume on another device).
          const projected = prev.progressMs + Math.max(0, snapshotAt - prev.at)
          return Math.abs(nextAnchor.progressMs - projected) > 1000 ? nextAnchor : prev
        })
      } catch {
        // Keep the last known status when the endpoint is unavailable.
      }
    }

    void refresh()

    const interval = window.setInterval(() => {
      void refresh()
    }, pollIntervalMs)

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    document.addEventListener('visibilitychange', onVisibilityChange)

    return () => {
      mounted = false
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [api, endpoint, pollIntervalMs])

  // Advance progress locally between polls. Paused tracks stay put.
  useEffect(() => {
    if (!status?.playing || !anchor) return
    const interval = window.setInterval(() => setNow(Date.now()), 500)
    return () => window.clearInterval(interval)
  }, [status?.playing, anchor])

  const progress = (() => {
    if (!status || !anchor || anchor.key !== trackKey(status)) return null
    const duration = status.durationMs
    if (!duration || duration <= 0) return null

    const current = Math.min(
      duration,
      anchor.progressMs + (status.playing ? Math.max(0, now - anchor.at) : 0)
    )
    return { current, duration, percent: Math.min(100, (current / duration) * 100) }
  })()

  const upNext = status?.playing ? status.next : null
  if (!status) return null

  return (
    <section className={className ? `spb-banner ${className}` : 'spb-banner'}>
      <a
        href={status.url}
        target="_blank"
        rel="noreferrer"
        className="spb-banner__link"
        aria-label={`${status.playing ? 'Now playing' : 'Last played'} on Spotify: ${status.track} by ${status.artist}${
          progress ? `, ${formatTime(progress.current)} of ${formatTime(progress.duration)}` : ''
        }${upNext?.track ? `, up next: ${upNext.track} by ${upNext.artist}` : ''}`}
      >
        <img
          src={status.image}
          alt=""
          aria-hidden="true"
          className="spb-banner__backdrop"
        />
        <div className="spb-banner__overlay" />

        <div className="spb-banner__content">
          <div className="spb-banner__meta">
            <span className="spb-banner__badge">▶ Spotify</span>
            <span className="spb-banner__label">
              {status.playing ? 'Now playing' : 'Last played'}
            </span>
            {progress && (
              <span className="spb-banner__time">
                {formatTime(progress.current)} / {formatTime(progress.duration)}
              </span>
            )}
          </div>
          <p className="spb-banner__title">{status.track}</p>
          <p className="spb-banner__artist">{status.artist}</p>

          {upNext?.track && (
            <div className="spb-banner__up-next">
              {upNext.image && (
                <img
                  src={upNext.image}
                  alt=""
                  aria-hidden="true"
                  className="spb-banner__up-next-image"
                />
              )}
              <span className="spb-banner__up-next-label">Up next</span>
              <span className="spb-banner__up-next-title">
                {upNext.track}
                {upNext.artist && <span className="spb-banner__up-next-artist"> — {upNext.artist}</span>}
              </span>
            </div>
          )}
        </div>

        <img
          src={status.image}
          alt={status.album ? `${status.album} album art` : 'Album art'}
          className="spb-banner__art"
        />

        {progress && (
          <div
            className="spb-banner__progress"
            role="progressbar"
            aria-label="Track progress"
            aria-valuemin={0}
            aria-valuemax={progress.duration}
            aria-valuenow={Math.round(progress.current)}
          >
            <div className="spb-banner__progress-fill" style={{ width: `${progress.percent}%` }}>
              <span className="spb-banner__progress-dot" />
            </div>
          </div>
        )}
      </a>
    </section>
  )
}
