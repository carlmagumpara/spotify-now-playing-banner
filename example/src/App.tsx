import { useId, useState, type FormEvent } from 'react'
import { SpotifyBanner } from 'spotify-now-playing-banner'
import 'spotify-now-playing-banner/styles.css'
import { fixtureStatus } from './fixture'
import './page.css'

const DEFAULT_ENDPOINT = 'https://portfolio-v2-iota-jade.vercel.app/api/spotify'
const POLL_INTERVAL_MS = 3000

function normalizeEndpoint(value: string | null | undefined) {
  if (!value) return DEFAULT_ENDPOINT
  try {
    const url = new URL(value)
    return url.protocol === 'http:' || url.protocol === 'https:' ? value : DEFAULT_ENDPOINT
  } catch {
    return DEFAULT_ENDPOINT
  }
}

function endpointFromUrl() {
  return normalizeEndpoint(new URLSearchParams(window.location.search).get('endpoint'))
}

const usage = `import { SpotifyBanner } from 'spotify-now-playing-banner'
import 'spotify-now-playing-banner/styles.css'

export function NowPlaying() {
  return (
    <SpotifyBanner endpoint="${DEFAULT_ENDPOINT}" />
  )
}`

export default function App() {
  const [endpoint, setEndpoint] = useState(endpointFromUrl)
  const [draft, setDraft] = useState(endpoint)
  const inputId = useId()

  const applyEndpoint = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const next = normalizeEndpoint(draft.trim())
    setEndpoint(next)
    setDraft(next)

    const url = new URL(window.location.href)
    if (next === DEFAULT_ENDPOINT) url.searchParams.delete('endpoint')
    else url.searchParams.set('endpoint', next)
    window.history.replaceState(null, '', url)
  }

  return (
    <div className="demo-page">
      <header className="demo-header">
        <a className="demo-brand" href="#top">
          <span className="demo-brand-mark" aria-hidden="true">
            ▶
          </span>
          <span>spotify-now-playing-banner</span>
        </a>
        <nav className="demo-nav" aria-label="Main navigation">
          <a href="#preview">Preview</a>
          <a href="#features">Features</a>
          <a href="#usage">Usage</a>
          <a href="https://www.npmjs.com/package/spotify-now-playing-banner" target="_blank" rel="noreferrer">
            npm ↗
          </a>
        </nav>
      </header>

      <main id="top">
        <section className="demo-hero">
          <span className="demo-eyebrow">React component · MIT licensed</span>
          <h1>
            Your now-playing, <span>beautifully on display.</span>
          </h1>
          <p>
            Drop one component into your app to show the current track, live progress, album art,
            and what&apos;s up next. No dashboard, no config, no credentials in your bundle.
          </p>
          <div className="demo-hero-actions">
            <a className="demo-button" href="#preview">
              See it live
            </a>
            <a className="demo-button demo-button--ghost" href="#usage">
              Get the code
            </a>
          </div>
        </section>

        <section className="demo-preview" id="preview" aria-labelledby="preview-heading">
          <div className="demo-preview-head">
            <div>
              <span className="demo-kicker">Live preview</span>
              <h2 id="preview-heading">Playing right now</h2>
            </div>
            <span className="demo-live">
              <span className="demo-live-dot" aria-hidden="true" />
              Polls every {POLL_INTERVAL_MS / 1000}s
            </span>
          </div>

          <SpotifyBanner
            endpoint={endpoint}
            initialStatus={fixtureStatus}
            pollIntervalMs={POLL_INTERVAL_MS}
            className="demo-banner"
          />

          <form className="demo-endpoint" onSubmit={applyEndpoint}>
            <label htmlFor={inputId}>Status endpoint</label>
            <div className="demo-endpoint-row">
              <input
                id={inputId}
                type="url"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                spellCheck={false}
                autoComplete="off"
              />
              <button type="submit">Use endpoint</button>
            </div>
            <p>
              This demo reads a public endpoint — no Spotify credentials are used in the browser.
              You can <a href={endpoint} target="_blank" rel="noreferrer">inspect the JSON</a> or point
              the component at your own handler with <code>?endpoint=</code>.
            </p>
          </form>
        </section>

        <section className="demo-features" id="features" aria-labelledby="features-heading">
          <h2 id="features-heading">Everything in one component</h2>
          <div className="demo-feature-grid">
            <article className="demo-card">
              <span className="demo-card-icon" aria-hidden="true">▸</span>
              <h3>Live progress</h3>
              <p>The bar advances between polls, re-anchors on seeks, and pauses with the track.</p>
            </article>
            <article className="demo-card">
              <span className="demo-card-icon" aria-hidden="true">≫</span>
              <h3>Up next</h3>
              <p>Shows the queued track with its artwork while something is playing.</p>
            </article>
            <article className="demo-card">
              <span className="demo-card-icon" aria-hidden="true">◐</span>
              <h3>Bring your theme</h3>
              <p>Scoped styles and CSS custom properties make it easy to match your site.</p>
            </article>
          </div>
        </section>

        <section className="demo-usage" id="usage" aria-labelledby="usage-heading">
          <div>
            <span className="demo-kicker">Two-minute setup</span>
            <h2 id="usage-heading">One import, one component</h2>
            <p>
              Install with <code>npm install spotify-now-playing-banner</code>, import the stylesheet
              once, and pass your status endpoint. Credentials stay on your server.
            </p>
            <a
              className="demo-text-link"
              href="https://www.npmjs.com/package/spotify-now-playing-banner"
              target="_blank"
              rel="noreferrer"
            >
              Read the full documentation ↗
            </a>
          </div>
          <pre className="demo-code">
            <code>{usage}</code>
          </pre>
        </section>
      </main>

      <footer className="demo-footer">
        <span>Built with spotify-now-playing-banner</span>
        <a href="#top">Back to top ↑</a>
      </footer>
    </div>
  )
}
