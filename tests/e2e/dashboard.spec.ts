import { execFileSync } from 'node:child_process'

import { expect, test } from '@playwright/test'

import { credentials, entityState, setLight, waitForHa } from './support/ha'
import { signIn } from './support/signIn'

const tile = (page: import('@playwright/test').Page, name: string) =>
  page.locator('[data-slot="entity-tile"]', { has: page.getByText(name, { exact: true }) })

test.describe('dashboard', () => {
  test.beforeEach(async ({ page }, info) => {
    if (info.title === 'shows all rooms and the 200 helpers within 3 seconds after the sign-in (SC-001)') return
    await setLight('light.kitchen_lights', true)
    await signIn(page)
  })

  test('shows the rooms and the section without a room, and leaves out hidden entities', async ({ page }) => {
    await expect(page.locator('[data-slot="room-card"]', { hasText: 'Kitchen' }).first()).toContainText('Kitchen Lights')
    await expect(page.locator('[data-slot="room-card"]', { hasText: 'Living Room' }).first()).toContainText('Decorative Lights')
    await expect(page.locator('[data-slot="room-card"]', { hasText: 'No room' })).toBeVisible()
    await expect(page.getByText('Bed Light', { exact: true })).toHaveCount(0)
    await expect(page.getByText('Sun Next dawn', { exact: true })).toHaveCount(0)
  })

  test('shows hidden and diagnostic entities only while "Show all entities" is on, and starts with it off', async ({ page }) => {
    const toggle = page.getByRole('switch', { name: 'Show all entities' })
    await expect(toggle).toHaveAttribute('aria-checked', 'false')
    await toggle.click()
    await expect(page.getByText('Bed Light', { exact: true })).toBeVisible()
    await expect(page.getByText('Sun Next dawn', { exact: true })).toBeVisible()

    await page.reload()
    await page.locator('[data-slot="room-card"]').first().waitFor()
    await expect(page.getByRole('switch', { name: 'Show all entities' })).toHaveAttribute('aria-checked', 'false')
  })

  test('shows a state change made in Home Assistant within 2 seconds (SC-002)', async ({ page }) => {
    const kitchen = tile(page, 'Kitchen Lights').getByRole('switch')
    await expect(kitchen).toHaveAttribute('aria-checked', 'true')
    await setLight('light.kitchen_lights', false)
    await expect(kitchen).toHaveAttribute('aria-checked', 'false', { timeout: 2000 })
  })

  test('operates a light from the dashboard and shows the state Home Assistant confirms', async ({ page }) => {
    await tile(page, 'Kitchen Lights').getByRole('switch').click()
    await expect.poll(() => entityState('light.kitchen_lights')).toBe('off')
    await expect(tile(page, 'Kitchen Lights').getByRole('switch')).toHaveAttribute('aria-checked', 'false')
  })

  test('offers no control for a read-only entity', async ({ page }) => {
    await expect(tile(page, 'Outside Temperature').getByRole('switch')).toHaveCount(0)
  })

  test('shows all rooms and the 200 helpers within 3 seconds after the sign-in (SC-001)', async ({ page }) => {
    await setLight('light.kitchen_lights', true)
    let started = 0
    await signIn(page, credentials().viewer, () => { started = Date.now() })
    await expect.poll(() => page.locator('[data-slot="entity-tile"]').count(), { timeout: 3000 }).toBeGreaterThanOrEqual(200)
    expect(Date.now() - started).toBeLessThan(3000)
  })

  test('has no sideways scroll on a narrow screen (SC-008)', async ({ page }, info) => {
    test.skip(info.project.name !== 'narrow', 'checked at 360 px only')
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
    expect(overflow).toBeLessThanOrEqual(0)
  })

  test('warns while Home Assistant is down and removes the warning within 10 seconds of its return', async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'stops the shared Home Assistant once')
    test.setTimeout(240_000)
    execFileSync('docker', ['stop', 'homeassistant'])
    try {
      await expect(page.getByRole('alert')).toContainText('Home Assistant connection is interrupted', { timeout: 30_000 })
      await expect(page.locator('[data-slot="entity-tile"][data-stale="true"]').first()).toBeVisible()
    } finally {
      execFileSync('docker', ['start', 'homeassistant'])
    }
    await waitForHa()
    await expect(page.getByRole('alert')).toHaveCount(0, { timeout: 10_000 })
    await expect(tile(page, 'Kitchen Lights').getByRole('switch')).toBeEnabled()
  })
})
