# Spotify Now Playing Banner — demo

A small Vite + React landing page that demonstrates the banner component from this repository. It reads a public status endpoint by default, so you don't need Spotify credentials to run it.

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

## Endpoint

The default is:

```
https://portfolio-v2-iota-jade.vercel.app/api/spotify
```

You can paste another endpoint into the form on the page, or use a query parameter:

```
http://localhost:5173/?endpoint=https%3A%2F%2Fexample.com%2Fapi%2Fspotify
```

Only `http:` and `https:` URLs are accepted. The form updates the URL so the choice is shareable. Credentials are never passed to the browser in this demo.

## How the library is imported

`vite.config.ts` and `tsconfig.json` alias `spotify-now-playing-banner` (and its stylesheet) to the local `../src` files. That means the demo always reflects the current source and does not require a library build or a `file:` install. In a real app you would install the package normally instead.

## Deploy on Vercel

Create a new Vercel project pointing at this repository and set:

- **Root Directory:** `example`
- **Framework Preset:** Vite
- **Build Command:** `npm run build`
- **Output Directory:** `dist`

No environment variables are required.
