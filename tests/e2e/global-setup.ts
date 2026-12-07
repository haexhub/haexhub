import { prepareHa } from './support/ha'
import { currentStack, startStack } from './support/stack'

/** Starts a Home Assistant and a haexhub of its own for this run, prepares the Home Assistant, and returns the teardown. */
export default async function globalSetup(): Promise<() => void> {
  // One password per run, for the stack of this run; the workers inherit it.
  process.env.HAEXHUB_E2E_PASSWORD = `E2e-${crypto.randomUUID()}`
  const stack = currentStack()
  console.log(
    `end-to-end stack ${stack.project}: Home Assistant ${stack.haImage} (${stack.variant}) on ${stack.haUrl}, haexhub on ${stack.hubUrl}`,
  )
  const stop = startStack()
  try {
    await prepareHa()
  } catch (error) {
    try {
      stop()
    } catch {
      // Preserve the setup error while teardown is best-effort.
    }
    throw error
  }
  return stop
}
