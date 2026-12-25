/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import type { Plugin } from 'vite'

// The real server adds this mark when it serves the built site (server/static.ts).
const markServer: Plugin = {
  name: 'clickproof-server-mark',
  transformIndexHtml: () => [{ tag: 'meta', attrs: { name: 'clickproof-server', content: 'on' }, injectTo: 'head-prepend' }],
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  plugins: [react(), ...(mode === 'server' ? [markServer] : [])],
  // Relative asset paths, so the built site works from any folder or sub-path on a static host.
  base: './',
  // `npm run dev:web` (mode "server") talks to `npm run dev:server` for shared studies.
  server: mode === 'server' ? { proxy: { '/api': `http://localhost:${process.env.PORT || 3000}` } } : undefined,
  test: {
    projects: [
      {
        extends: true,
        test: { name: 'app', include: ['src/**/*.test.{ts,tsx}'], environment: 'jsdom', setupFiles: ['./src/test/setup.ts'] },
      },
      {
        extends: true,
        test: { name: 'server', include: ['server/**/*.test.ts'], environment: 'node' },
      },
    ],
  },
}))
