import { cloudflare } from '@cloudflare/vite-plugin'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

import { fixtureApi } from './fixtures/fixture-api.ts'

// The dev server answers /api/v1/admin from fixtures, so this app needs no API process.
// The build makes the assets of the Worker.
export default defineConfig(({ command }) => ({
  plugins: [react(), tailwindcss(), command === 'serve' ? fixtureApi() : cloudflare()],
  server: {
    port: 5174,
    strictPort: true,
    watch: { ignored: ['**/.cloudflare/**'] },
  },
}))
