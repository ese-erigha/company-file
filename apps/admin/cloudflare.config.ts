import { defineConfig } from 'cf/config'

export default defineConfig({
  worker: {
    name: 'company-file-staging-admin',
    compatibilityDate: '2026-11-11',
    assets: { notFoundHandling: 'single-page-application' },
    workersDev: true,
  },
})
