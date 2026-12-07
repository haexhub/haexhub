// Lists the content-security-policy hashes of the inline scripts of a generated page.
//
// The page holds an inline import map and an inline configuration script whose text changes with every
// build, so the policy cannot name them in advance and must not allow every inline script
// (`'unsafe-inline'`). The image build runs this on `index.html` and keeps the result next to the files.
//
//   node csp-script-hashes.mjs <index.html> <output file>
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/** Inline scripts that run or configure the page; data blocks (`application/json`) are never executed. */
export function inlineScriptHashes(html) {
  const hashes = []
  for (const [, attributes, body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
    if (/\bsrc\s*=/i.test(attributes)) continue
    const type = /\btype\s*=\s*["']?([^"'\s>]+)/i.exec(attributes)?.[1]?.toLowerCase()
    if (type === 'application/json' || type === 'application/ld+json') continue
    const token = `'sha256-${createHash('sha256').update(body).digest('base64')}'`
    if (!hashes.includes(token)) hashes.push(token)
  }
  return hashes
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [, , input, output] = process.argv
  if (!input || !output) {
    console.error('usage: node csp-script-hashes.mjs <index.html> <output file>')
    process.exit(2)
  }
  writeFileSync(output, `${inlineScriptHashes(readFileSync(input, 'utf8')).join(' ')}\n`)
}
