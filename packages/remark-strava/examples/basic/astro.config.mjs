import {defineConfig} from "astro/config"
import remarkStrava from "remark-strava"

// Embed mode for the Markdown pages, render mode is in pages/render.astro
export default defineConfig({
  markdown: {remarkPlugins: [remarkStrava]},
  server: {port: 8118},
  vite: {
    server: {strictPort: true},
    preview: {strictPort: true},
  },
})
