import { defineConfig } from 'cf/config'

const config = {
  worker: {
    name: 'company-file-staging-admin',
    compatibilityDate: '2026-11-11',
    assets: { notFoundHandling: 'single-page-application' as const },
    workersDev: true,
  },
}

export default defineConfig(config)
