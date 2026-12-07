import { prepareHa } from './support/ha'

export default async function globalSetup(): Promise<void> {
  await prepareHa()
}
