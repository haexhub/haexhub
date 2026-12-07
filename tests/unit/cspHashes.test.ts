import { createHash } from 'node:crypto'

import { describe, expect, it } from 'vitest'

// @ts-expect-error plain ESM script that the image build runs with node
import { inlineScriptHashes } from '../../docker/csp-script-hashes.mjs'

const hash = (text: string) => `'sha256-${createHash('sha256').update(text).digest('base64')}'`

describe('inlineScriptHashes', () => {
  it('hashes an inline classic script and an inline import map, byte for byte', () => {
    const html = '<head><script type="importmap">{"imports":{}}</script><script>window.__NUXT__={}</script></head>'
    expect(inlineScriptHashes(html)).toEqual([hash('{"imports":{}}'), hash('window.__NUXT__={}')])
  })

  it('leaves out scripts with a source, which the policy allows as files of this origin', () => {
    expect(inlineScriptHashes('<script src="/a.js"></script><script type="module" src="/b.js"></script>')).toEqual([])
  })

  it('leaves out data blocks, which are never executed', () => {
    expect(inlineScriptHashes('<script type="application/json" id="d">[1]</script>')).toEqual([])
  })

  it('keeps inline module scripts and treats a script as inline whatever its other attributes are', () => {
    expect(inlineScriptHashes('<script type="module" nonce="x">import "/a.js"</script>')).toEqual([hash('import "/a.js"')])
  })

  it('does not repeat a hash', () => {
    expect(inlineScriptHashes('<script>a()</script><script>a()</script>')).toEqual([hash('a()')])
  })

  it('finds nothing in a page without inline scripts', () => {
    expect(inlineScriptHashes('<html><body>hi</body></html>')).toEqual([])
  })
})
