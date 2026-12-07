import { execFileSync } from 'node:child_process'

import { expect, test } from '@playwright/test'

import { adminSocket, credentials, HA_URL, login, waitForHa } from './support/ha'

test.describe('delivery', () => {
  test.beforeEach(({}, info) => {
    test.skip(info.project.name !== 'desktop', 'one run is enough')
  })

  async function areaNames(): Promise<string[]> {
    const { admin, password } = credentials()
    const socket = await adminSocket(await login(admin, password))
    try {
      const areas = await socket.call<Array<{ name: string }>>({ type: 'config/area_registry/list' })
      return areas.map((area) => area.name).sort()
    } finally {
      socket.close()
    }
  }

  test('haexhub answers with the sign-in screen and Home Assistant answers at its own address', async ({ page, request }) => {
    await page.goto('/')
    await expect(page.getByRole('button', { name: 'Sign in with Home Assistant' })).toBeVisible()
    expect((await request.get(HA_URL)).ok()).toBe(true)
  })

  test('the header link leads to the Home Assistant interface', async ({ page }) => {
    await page.goto('/')
    const link = page.getByRole('link', { name: 'Open Home Assistant' })
    await expect(link).toHaveAttribute('href', HA_URL)
    const [target] = await Promise.all([page.context().waitForEvent('page'), link.click()])
    await target.waitForURL((url) => new URL(url).origin === new URL(HA_URL).origin)
  })

  test('answers every request with a content-security policy that allows its own scripts only by hash', async ({ request }) => {
    const policy = (await request.get('/')).headers()['content-security-policy']!
    expect(policy).toContain("default-src 'self'")
    expect(policy).toMatch(/script-src 'self'( 'sha256-[A-Za-z0-9+/]+=*')+/)
    expect(policy).not.toContain('unsafe-inline')
    expect(policy).toContain("frame-ancestors 'none'")
  })

  test('keeps the Home Assistant account and areas after down and up, and after replacing only haexhub (SC-006)', async () => {
    test.setTimeout(480_000)
    const before = await areaNames()
    expect(before).toContain('Kitchen')

    execFileSync('docker', ['compose', 'down'], { stdio: 'inherit' })
    execFileSync('docker', ['compose', 'up', '-d'], { stdio: 'inherit' })
    await waitForHa()
    expect(await areaNames()).toEqual(before)

    execFileSync('docker', ['compose', 'up', '-d', '--build', '--force-recreate', '--no-deps', 'haexhub'], { stdio: 'inherit' })
    expect(await areaNames()).toEqual(before)
  })
})
