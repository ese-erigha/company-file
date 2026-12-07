import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

import { fixtureApi } from './fixtures/fixture-api.ts'

// The dev server answers /api/v1 from fixtures, so the screens need no API process.
export default defineConfig({
  plugins: [react(), tailwindcss(), fixtureApi()],
  server: {
    port: 5173,
    strictPort: true,
  },
})
