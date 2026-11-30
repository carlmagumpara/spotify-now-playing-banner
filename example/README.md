# Spotify Now Playing Banner — demo

A small Vite + React landing page that demonstrates the banner component from this repository: [carlmagumpara/spotify-now-playing-banner](https://github.com/carlmagumpara/spotify-now-playing-banner). Provide your Spotify credentials in the preview form to call Spotify directly from the browser; until then, a fixture is shown.

## Run locally

```sh
cd example
npm install
npm run dev
```

Other scripts:

```sh
npm run typecheck
npm run build
npm run preview
```

## Credentials

Use the form in the preview to provide a client ID, client secret, and refresh token. The banner then calls `api.spotify.com` directly through the `credentials` prop, as shown in the Usage code snippet on the page.

> **Warning:** anything passed to a client component is public. Anyone can read these values in the browser, so use throwaway credentials for the demo only. For real applications, keep credentials on a server and use the bundled server handler described in the main README.

Credentials are kept in component memory only — they are never written to the URL, and the **Clear** button removes them.

## How the library is imported

`vite.config.ts` and `tsconfig.json` alias `spotify-now-playing-banner` (and its stylesheet) to the local `../src` files. That means the demo always reflects the current source and does not require a library build or a `file:` install. In a real app you would install the package normally instead.

## Deploy on Vercel

Build settings live in `vercel.json`, so importing the repository into Vercel needs no manual configuration:

- Import the repository as-is: the root `vercel.json` installs this folder's dependencies, builds it, and serves `example/dist`.
- Or set **Root Directory** to `example`: `example/vercel.json` then takes over.

This folder is self-contained. `axios` is declared as a dependency and Vite dedupes `react`, `react-dom`, and `axios`, so the aliased `../src` files resolve against this app's `node_modules` and React has a single dispatcher.

No environment variables are required — credentials are entered in the browser form.
