import type { Page } from '@playwright/test'

import { credentials } from './ha'

/** Signs in the way a person does: the button, the Home Assistant login page, and back to the dashboard. */
export async function signIn(page: Page, username: string = credentials().viewer, onReturn?: () => void): Promise<void> {
  await page.goto('/')
  await page.getByRole('button', { name: 'Sign in with Home Assistant' }).click()
  await page.waitForURL(/\/auth\/authorize/)
  await page.getByLabel('Username').fill(username)
  await page.locator('input[type=password]').fill(credentials().password)
  await page.getByRole('button', { name: /log in/i }).click()
  await page.waitForURL((url) => !url.pathname.startsWith('/auth'))
  onReturn?.()
  await page.locator('[data-slot="room-card"]').first().waitFor()
}
