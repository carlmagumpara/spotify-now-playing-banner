# spotify-now-playing-banner

A small React component that shows what you're listening to on Spotify — track, artist, album art, live progress, and the next item in your queue.

Credentials are passed explicitly by you. **The package never reads environment variables.** You can pass them as component props (direct browser calls, with the security caveat below) or to the bundled server handler (recommended).

![The Spotify now-playing banner showing the current track, artist, album art, progress bar, and the next item in the queue](https://raw.githubusercontent.com/carlmagumpara/spotify-now-playing-banner/main/sample.png)

## Use cases

- **Personal site or portfolio** — add a "now playing" strip to your homepage or about page with album art, a live progress bar, and a link to the track on Spotify.
- **Stream and recording overlays** — show the current track and what's up next on camera; progress advances locally between polls, so the bar stays smooth without hammering the API.
- **Public websites** — keep credentials private by hosting the bundled server handler, then embed the banner on any origin. `endpoint` accepts a full URL and the handler sets permissive CORS headers.
- **Server-rendered pages** — call `getSpotifyStatus()` in a server component to render a snapshot immediately and pass it as `initialStatus`; the client takes over polling from there.
- **Static or no-JS surfaces** — supply a `SpotifyStatus` from your own data with `pollIntervalMs={0}` to show a fixed "last played" card that never fetches.
- **Dashboards and multi-account pages** — each `createSpotifyApi()` instance has its own token and status caches, so you can display several listeners side by side without mixing credentials.
- **Local tools and prototypes** — for personal/local use, pass credentials straight as props and skip the server entirely (subject to the security note below).
- **Themed widgets** — override the `--spb-*` custom properties and add your own `className` to match a dark dashboard, an overlay, or your brand colors.

## Install

```sh
npm install spotify-now-playing-banner
```

React 18 or newer is required as a peer dependency. The Spotify client uses the built-in `fetch` API; there are no runtime dependencies.

## Usage with credentials as props

```tsx
import { SpotifyBanner } from 'spotify-now-playing-banner'
import 'spotify-now-playing-banner/styles.css'

export function NowPlaying() {
  return (
    <SpotifyBanner
      credentials={{
        clientId: 'your-client-id',
        clientSecret: 'your-client-secret',
        refreshToken: 'your-refresh-token'
      }}
    />
  )
}
```

Shorthand props are also supported:

```tsx
<SpotifyBanner
  clientId="your-client-id"
  clientSecret="your-client-secret"
  refreshToken="your-refresh-token"
/>
```

When credentials are present, the component calls `api.spotify.com` directly with `fetch` and no `endpoint` is needed.

> **Security warning:** props are part of the client bundle. Anyone can read your `clientSecret` and `refreshToken`. Use this only for personal/local tools where exposure is acceptable. For public sites, use the server handler below.

## Usage with the bundled server handler (recommended)

Your app reads its own environment (the package does not), passes the credentials to the handler, and the component needs no props:

```ts
// app/api/spotify/route.ts
import { createSpotifyHandler } from 'spotify-now-playing-banner/server'

const handler = createSpotifyHandler({
  clientId: process.env.SPOTIFY_CLIENT_ID!,
  clientSecret: process.env.SPOTIFY_CLIENT_SECRET!,
  refreshToken: process.env.SPOTIFY_REFRESH_TOKEN!
})

export const GET = handler
export const OPTIONS = handler
```

```ts
// api/spotify.mjs — Next.js Pages Router / Vercel Node function
import { createSpotifyHandler } from 'spotify-now-playing-banner/server'

export default createSpotifyHandler({
  clientId: process.env.SPOTIFY_CLIENT_ID,
  clientSecret: process.env.SPOTIFY_CLIENT_SECRET,
  refreshToken: process.env.SPOTIFY_REFRESH_TOKEN
})
```

```tsx
<SpotifyBanner />
```

The handler accepts both a Web `Request` and a Node `(req, res)` pair, caches snapshots for 5 seconds, and sets permissive CORS headers so a site on another origin can poll it.

## Props

| Prop | Type | Default | Description |
| --- | --- | --- | --- |
| `credentials` | `{ clientId, clientSecret, refreshToken }` | – | Call Spotify directly from the browser. **Publicly visible.** |
| `clientId` | `string` | – | Shorthand for `credentials.clientId`. |
| `clientSecret` | `string` | – | Shorthand for `credentials.clientSecret`. |
| `refreshToken` | `string` | – | Shorthand for `credentials.refreshToken`. |
| `endpoint` | `string` | `/api/spotify` | Status URL used when no credentials are passed. Not needed with the bundled handler. May be a full cross-origin URL. |
| `initialStatus` | `SpotifyStatus \| null` | `null` | Status to render before the first successful poll. The component renders nothing until it has data. |
| `pollIntervalMs` | `number` | `3000` | Polling interval. Set to `0` to disable polling and render only `initialStatus`. |
| `className` | `string` | – | Extra class names on the root `<section>`. |

The component re-fetches immediately when the tab becomes visible again, ignores stale/out-of-order responses, and locally advances the progress bar between polls. It also detects seeks or playback on another device and re-anchors progress.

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

## Spotify API (browser-safe helpers)

Everything is exported from the main entry, and also from `spotify-now-playing-banner/server`:

| Export | Description |
| --- | --- |
| `createSpotifyApi(credentials, options?)` | Credential-bound client with its own token/status caches. |
| `getSpotifyStatus(credentials, options?)` | One-off status fetch (call `api.getStatus()` to reuse a cache). |
| `fetchSpotifyStatus(credentials, options?)` | One-off fetch including `ageMs`. |
| `createSpotifyHandler(options)` | Server endpoint factory; options include the three credentials. |
| `SpotifyError` | Error type with an optional HTTP `status`. |

Each `SpotifyApi` instance keeps its own caches, so different credentials never share state.

```ts
import { createSpotifyApi } from 'spotify-now-playing-banner'

const api = createSpotifyApi(
  { clientId: 'id', clientSecret: 'secret', refreshToken: 'token' },
  { cacheMs: 10_000 }
)
const status = await api.getStatus()
api.clearCache()
```

Options: `cacheMs` (default 5000), `tokenUrl` and `apiBaseUrl` (overrides, useful for tests). The handler additionally accepts `cors: false` to disable CORS headers.

Need a refresh token to try these helpers? The [Spotify Refresh Token Generator](https://spotify-refresh-token-generator.netlify.app) can generate one from your client ID and client secret.

```tsx
// Server component: render a snapshot immediately.
import { getSpotifyStatus } from 'spotify-now-playing-banner/server'
import { SpotifyBanner } from 'spotify-now-playing-banner'

export default async function Page() {
  const status = await getSpotifyStatus({
    clientId: process.env.SPOTIFY_CLIENT_ID!,
    clientSecret: process.env.SPOTIFY_CLIENT_SECRET!,
    refreshToken: process.env.SPOTIFY_REFRESH_TOKEN!
  })
  return <SpotifyBanner initialStatus={status} />
}
```

## API contract

The status JSON (returned by the handler, `api.getStatus()`, or your own endpoint) looks like:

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
- `ageMs` — optional age of a cached snapshot in ms, used to keep progress accurate.

The handler returns `null` when nothing is available; the component keeps its last known data. Errors return `{ error }` with a 500/502 status.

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

## Demo and deployment

The `example/` folder is a Vite landing page for the banner, preconfigured for Vercel through `vercel.json` at the repository root (and `example/vercel.json` if you set the Root Directory to `example`). See [example/README.md](example/README.md) for local development and deployment details.
