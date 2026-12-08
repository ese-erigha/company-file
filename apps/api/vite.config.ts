import { cloudflare } from '@cloudflare/vite-plugin'
import { defineConfig } from 'vite'

const config = {
  plugins: [cloudflare()],
}

export default defineConfig(config)
