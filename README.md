# spotify-now-playing-banner

A small React component that shows what you're listening to on Spotify — track, artist, album art, live progress, and the next item in your queue — and keeps it up to date by polling your own API endpoint.

No Spotify credentials are shipped to the browser. Your server holds them and exposes a read-only status endpoint.

## Install

```sh
npm install spotify-now-playing-banner
```

React 18 or newer is required as a peer dependency.

## Usage

```tsx
import { SpotifyBanner } from 'spotify-now-playing-banner'
import 'spotify-now-playing-banner/styles.css'

export function NowPlaying() {
  return <SpotifyBanner endpoint="/api/spotify" />
}
```

You can render a build-time snapshot immediately and update it from the API:

```tsx
import lastPlayed from './data/last-played.json'
import { SpotifyBanner, type SpotifyStatus } from 'spotify-now-playing-banner'
import 'spotify-now-playing-banner/styles.css'

export function NowPlaying() {
  return (
    <SpotifyBanner
      endpoint="https://your-api.example.com/api/spotify"
      initialStatus={lastPlayed as SpotifyStatus}
      pollIntervalMs={5000}
      className="my-banner"
    />
  )
}
```

### Props

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `endpoint` | `string` | `/api/spotify` | URL that returns a `SpotifyStatus` JSON object. May be a full cross-origin URL. |
| `initialStatus` | `SpotifyStatus \| null` | `null` | Status to render before the first successful poll. The component renders nothing until it has data. |
| `pollIntervalMs` | `number` | `3000` | Polling interval. Set to `0` to disable polling and render only `initialStatus`. |
| `className` | `string` | – | Extra class names on the root `<section>`. |

The component re-fetches immediately when the tab becomes visible again, ignores stale/out-of-order responses, and locally advances the progress bar between polls. It also detects seeks or playback on another device and re-anchors progress.

## API contract

The endpoint must respond to `GET` with one of these JSON shapes:

```json
{
  "playing": true,
  "track": "Song name",
  "artist": "Artist name",
  "album": "Album name",
  "image": "https://i.scdn.co/image/...",
  "url": "https://open.spotify.com/track/...",
  "playedAt": "2026-01-01T12:00:00.000Z",
  "progressMs": 42100,
  "durationMs": 215000,
  "next": {
    "track": "Next song",
    "artist": "Next artist",
    "album": "Next album",
    "image": "https://i.scdn.co/image/...",
    "url": "https://open.spotify.com/track/..."
  },
  "ageMs": 1200
}
```

Fields:

- `playing` — whether the track is currently playing.
- `playedAt` — ISO timestamp, or `null`.
- `progressMs` / `durationMs` — optional; progress is hidden when absent.
- `next` — optional queued item; only displayed while `playing` is `true`.
- `ageMs` — optional age of a server-cached snapshot in ms, used to keep progress accurate.

Return `null` (or a non-2xx status) when nothing is available; the component keeps its last known data.

## Server setup

The endpoint needs Spotify credentials in environment variables:

```sh
SPOTIFY_CLIENT_ID=...
SPOTIFY_CLIENT_SECRET=...
SPOTIFY_REFRESH_TOKEN=...
```

A ready-to-use implementation lives in the source repository:

- `lib/spotify.mjs` — refreshes the access token, reads `me/player/currently-playing`, the queue, and `me/player/recently-played`, and normalizes the result.
- `api/spotify.mjs` — a Vercel-style handler that caches responses for 5 seconds and sets `Access-Control-Allow-Origin: *` for cross-origin sites.

If your site is on a different origin than the API, enable CORS on the endpoint (the included handler already does).

## Styling

Import `spotify-now-playing-banner/styles.css` once. It contains only scoped `.spb-*` rules — no global reset and no Tailwind dependency. Override these custom properties on `.spb-banner` (or a parent) to match your theme:

```css
.my-banner {
  --spb-accent: #1ed760;
  --spb-overlay: rgb(0 0 0 / 70%);
  --spb-radius: 1rem;
}
```

Available variables: `--spb-radius`, `--spb-accent`, `--spb-overlay`, `--spb-surface`, `--spb-border`, `--spb-text`, `--spb-muted`, `--spb-faint`.

## Development

```sh
npm install
npm run typecheck
npm run build
npm pack --dry-run
```

`npm pack --dry-run` prints the exact files that would be published (`dist/`, this README, and the license). Credentials and local data files are not included.

Maintainers publish with `npm login` followed by `npm publish`; use `npm version patch|minor|major` before each release.
