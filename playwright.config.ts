import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: 'tests/e2e',
  use: {
    baseURL: process.env.HAEXHUB_URL ?? 'http://localhost:8124',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    { name: 'narrow', use: { ...devices['Desktop Chrome'], viewport: { width: 360, height: 800 } } },
  ],
})
