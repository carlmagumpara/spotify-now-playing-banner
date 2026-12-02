import { useId, useState, type FormEvent } from 'react'
import { Analytics } from '@vercel/analytics/react'
import { SpotifyBanner, type SpotifyCredentials } from 'spotify-now-playing-banner'
import 'spotify-now-playing-banner/styles.css'
import { fixtureStatus } from './fixture'
import './page.css'

const POLL_INTERVAL_MS = 3000
const DEFAULT_ENDPOINT = 'https://portfolio-v2-iota-jade.vercel.app/api/spotify'
const EMPTY_CREDENTIALS: SpotifyCredentials = {
  clientId: '',
  clientSecret: '',
  refreshToken: ''
}

const usage = `import { SpotifyBanner } from 'spotify-now-playing-banner'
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
}`

export default function App() {
  const [credentials, setCredentials] = useState<SpotifyCredentials | null>(null)
  const [credentialsDraft, setCredentialsDraft] = useState<SpotifyCredentials>(EMPTY_CREDENTIALS)

  const clientIdInputId = useId()
  const clientSecretInputId = useId()
  const refreshTokenInputId = useId()

  const updateCredential = (field: keyof SpotifyCredentials, value: string) => {
    setCredentialsDraft((prev) => ({ ...prev, [field]: value }))
  }

  const applyCredentials = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const next = {
      clientId: credentialsDraft.clientId.trim(),
      clientSecret: credentialsDraft.clientSecret.trim(),
      refreshToken: credentialsDraft.refreshToken.trim()
    }
    if (!next.clientId || !next.clientSecret || !next.refreshToken) return
    setCredentials(next)
    setCredentialsDraft(next)
  }

  const clearCredentials = () => {
    setCredentials(null)
    setCredentialsDraft(EMPTY_CREDENTIALS)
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
          <a
            href="https://github.com/carlmagumpara/spotify-now-playing-banner"
            target="_blank"
            rel="noreferrer"
          >
            GitHub ↗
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
            and what&apos;s up next. No dashboard, no config.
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
              {credentials ? 'Direct Spotify calls' : `Polls every ${POLL_INTERVAL_MS / 1000}s`}
            </span>
          </div>

          <SpotifyBanner
            credentials={credentials ?? undefined}
            endpoint={DEFAULT_ENDPOINT}
            initialStatus={fixtureStatus}
            pollIntervalMs={POLL_INTERVAL_MS}
            className="demo-banner"
          />

          <div className="demo-config">
            <form className="demo-config-form" onSubmit={applyCredentials}>
              <label htmlFor={clientIdInputId}>Spotify credentials</label>
              <div className="demo-credentials-grid">
                <input
                  id={clientIdInputId}
                  type="text"
                  aria-label="Client ID"
                  placeholder="Client ID"
                  value={credentialsDraft.clientId}
                  onChange={(event) => updateCredential('clientId', event.target.value)}
                  spellCheck={false}
                  autoComplete="off"
                />
                <input
                  id={clientSecretInputId}
                  type="password"
                  aria-label="Client secret"
                  placeholder="Client secret"
                  value={credentialsDraft.clientSecret}
                  onChange={(event) => updateCredential('clientSecret', event.target.value)}
                  spellCheck={false}
                  autoComplete="off"
                />
                <input
                  id={refreshTokenInputId}
                  type="password"
                  aria-label="Refresh token"
                  placeholder="Refresh token"
                  value={credentialsDraft.refreshToken}
                  onChange={(event) => updateCredential('refreshToken', event.target.value)}
                  spellCheck={false}
                  autoComplete="off"
                />
              </div>
              <div className="demo-form-actions">
                <button type="submit">Use credentials</button>
                {credentials && (
                  <button type="button" className="demo-button-secondary" onClick={clearCredentials}>
                    Clear
                  </button>
                )}
              </div>
              <p>
                Without credentials, the preview polls <code>{DEFAULT_ENDPOINT}</code>.
                With credentials, the component calls <code>api.spotify.com</code> from the browser.
                These values are public to anyone inspecting the page — use throwaway credentials only.
                For real sites, prefer the server handler described in the README. Credentials are held
                in memory and are not written to the URL.
              </p>
            </form>
          </div>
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
              once, and pass your Spotify credentials to the component.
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
        <span>
          Built with{' '}
          <a
            href="https://github.com/carlmagumpara/spotify-now-playing-banner"
            target="_blank"
            rel="noreferrer"
          >
            spotify-now-playing-banner
          </a>
        </span>
        <a href="#top">Back to top ↑</a>
      </footer>

      <Analytics />
    </div>
  )
}
