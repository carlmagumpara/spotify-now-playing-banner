import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const fromSrc = (file: string) => fileURLToPath(new URL(`../src/${file}`, import.meta.url))

export default defineConfig({
  plugins: [react()],
  resolve: {
    // The library source lives outside this app's root. Without deduping,
    // it resolves its own copies of react/axios from the repository root,
    // which gives React two dispatchers and breaks hooks at runtime.
    dedupe: ['react', 'react-dom', 'axios'],
    alias: [
      // Consume the local source through the same import paths a package user
      // would write, so the demo needs no library build or install step.
      { find: /^spotify-now-playing-banner\/styles\.css$/, replacement: fromSrc('styles.css') },
      { find: /^spotify-now-playing-banner$/, replacement: fromSrc('index.ts') }
    ]
  }
})
