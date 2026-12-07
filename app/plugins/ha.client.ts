import { createHaApp } from '~/lib/ha/app'
import { loadConfig } from '~/lib/ha/config'
import { createHaClient } from '~/lib/ha/haClient'

/**
 * Reads the runtime configuration, creates the one Home Assistant client of this page and starts the
 * session from the tokens of an earlier visit. The start is not awaited: an unreachable Home Assistant
 * must not hold back the page.
 */
export default defineNuxtPlugin({
  name: 'ha',
  async setup() {
    const config = await loadConfig((url) => fetch(url), window.location)
    const haApp = createHaApp(createHaClient(config.haUrl))
    void haApp.start()
    return { provide: { haApp, haConfig: config } }
  },
})
