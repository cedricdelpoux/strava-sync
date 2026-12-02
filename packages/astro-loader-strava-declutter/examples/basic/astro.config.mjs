import {existsSync} from "node:fs"

import {defineConfig} from "astro/config"

// The Strava credentials are read from the environment by content.config.ts
if (existsSync(".env")) process.loadEnvFile()

export default defineConfig({
  server: {port: 8116},
  vite: {
    server: {strictPort: true},
    preview: {strictPort: true},
  },
})
