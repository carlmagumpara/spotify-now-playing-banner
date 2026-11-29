# spotify-now-playing-banner

A small React component that shows what you're listening to on Spotify — track, artist, album art, live progress, and the next item in your queue — plus a bundled server endpoint that reads Spotify for you.

No Spotify credentials are shipped to the browser. The server helper included in this package holds them, talks to Spotify with [axios](https://axios-http.com/), and exposes a read-only status endpoint at `/api/spotify`.

## Install

```sh
npm install spotify-now-playing-banner
```

React 18 or newer is required as a peer dependency. `axios` is installed automatically for the server helper.

## Usage

Mount the bundled handler at `/api/spotify`, then render the banner with no props:

```tsx
import { SpotifyBanner } from 'spotify-now-playing-banner'
import 'spotify-now-playing-banner/styles.css'

export function NowPlaying() {
  return <SpotifyBanner />
}
```

### 1. Set the credentials on the server

```sh
SPOTIFY_CLIENT_ID=...
SPOTIFY_CLIENT_SECRET=...
SPOTIFY_REFRESH_TOKEN=...
```

See [Spotify's guide](https://developer.spotify.com/documentation/web-api/concepts/authorization) for how to obtain a refresh token. These values must only exist on the server — never prefix them with `NEXT_PUBLIC_`/`VITE_` or import them into client code.

### 2. Expose the endpoint

**Next.js App Router** (`app/api/spotify/route.ts`):

```ts
import { createSpotifyHandler } from 'spotify-now-playing-banner/server'

export const GET = createSpotifyHandler()
export const OPTIONS = GET
```

**Next.js Pages Router / Vercel Node function** (`api/spotify.mjs`):

```js
import { createSpotifyHandler } from 'spotify-now-playing-banner/server'

export default createSpotifyHandler()
```

**Plain Node 18+ server:**

```js
import { createServer } from 'node:http'
import { createSpotifyHandler } from 'spotify-now-playing-banner/server'

const handler = createSpotifyHandler()
createServer((req, res) => {
  if (req.url === '/api/spotify') void handler(req, res)
  else {
    res.statusCode = 404
    res.end()
  }
}).listen(3000)
```

The handler accepts both a Web `Request` and a Node `(req, res)` pair, caches snapshots for 5 seconds, and sets permissive CORS headers so a site on a different origin can poll it.

### Optional props

```tsx
import lastPlayed from './data/last-played.json'
import { SpotifyBanner, type SpotifyStatus } from 'spotify-now-playing-banner'
import 'spotify-now-playing-banner/styles.css'

export function NowPlaying() {
  return (
    <SpotifyBanner
      initialStatus={lastPlayed as SpotifyStatus}
      pollIntervalMs={5000}
      className="my-banner"
    />
  )
}
```

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `endpoint` | `string` | `/api/spotify` | Override the status URL. Not needed when using the bundled handler. May be a full cross-origin URL. |
| `initialStatus` | `SpotifyStatus \| null` | `null` | Status to render before the first successful poll. The component renders nothing until it has data. |
| `pollIntervalMs` | `number` | `3000` | Polling interval. Set to `0` to disable polling and render only `initialStatus`. |
| `className` | `string` | – | Extra class names on the root `<section>`. |

The component re-fetches immediately when the tab becomes visible again, ignores stale/out-of-order responses, and locally advances the progress bar between polls. It also detects seeks or playback on another device and re-anchors progress.

## Server API

Everything is exported from `spotify-now-playing-banner/server`:

| Export | Description |
| --- | --- |
| `createSpotifyHandler(options?)` | Build the read-only endpoint (Web or Node style). |
| `getSpotifyStatus(options?)` | Fetch the status JSON directly, e.g. from a server component or a build script. |
| `fetchSpotifyStatus(options?)` | Same, but also returns `ageMs` for the server cache. |
| `credentialsFromEnv(env?)` | Read and validate the three credentials from an env object. |
| `clearSpotifyCache()` | Clear cached token/status (useful in tests). |
| `SpotifyError` | Error type with an optional HTTP `status`. |

Options let you override credentials explicitly, change the cache duration, or point at custom HTTP endpoints for tests:

```ts
const handler = createSpotifyHandler({
  clientId: process.env.MY_CLIENT_ID,
  clientSecret: process.env.MY_CLIENT_SECRET,
  refreshToken: process.env.MY_REFRESH_TOKEN,
  cacheMs: 10_000,
  cors: false
})
```

Credentials are resolved in this order: explicit option → environment variable.

```tsx
// Server component: render a snapshot immediately.
import { getSpotifyStatus } from 'spotify-now-playing-banner/server'
import { SpotifyBanner } from 'spotify-now-playing-banner'

export default async function Page() {
  const status = await getSpotifyStatus()
  return <SpotifyBanner initialStatus={status} />
}
```

## API contract

The endpoint responds to `GET` with one of these JSON shapes:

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

The endpoint returns `null` when nothing is available; the component keeps its last known data. Errors return a JSON `{ error }` body with a 500/502 status.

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
