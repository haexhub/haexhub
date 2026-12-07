import { defineConfig, devices } from '@playwright/test'

import { randomUUID } from 'node:crypto'

import { E2E_PROJECT, e2ePorts } from './tests/e2e/support/stack'

process.env.HAEXHUB_E2E_PROJECT = `${E2E_PROJECT}-${randomUUID().slice(0, 12)}`

export default defineConfig({
  testDir: 'tests/e2e',
  globalSetup: './tests/e2e/global-setup.ts',
  // Home Assistant is one shared system: the tests run one after the other.
  workers: 1,
  timeout: 60_000,
  use: {
    locale: 'en-US',
    baseURL: `http://localhost:${e2ePorts().hubPort}`,
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    { name: 'narrow', use: { ...devices['Desktop Chrome'], viewport: { width: 360, height: 800 } } },
  ],
})
