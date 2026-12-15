import { existsSync } from 'node:fs'
import { readFile, rm, writeFile } from 'node:fs/promises'
import { parseEnv } from 'node:util'
import { randomBytes } from 'node:crypto'
import { ready, server } from '@serenity-kit/opaque'

const reset = process.argv.includes('--reset')
if (reset || process.argv.includes('--if-missing')) {
  if (process.env.INKHERON_STATE_DIR)
    throw new Error(
      'For custom storage, run pnpm exec wrangler d1 migrations apply DB --local --persist-to <directory> and pnpm dev.'
    )
  if (reset) {
    await rm('.wrangler/blog', { recursive: true, force: true })
    process.exit(0)
  }
  if (existsSync('.wrangler/state') && !existsSync('.wrangler/blog'))
    console.log(
      'Starting a new blog in .wrangler/blog. Earlier data stays in .wrangler/state.'
    )
  if (existsSync('.dev.vars')) {
    const env = parseEnv(await readFile('.dev.vars', 'utf8'))
    if (!env.OPAQUE_SERVER_SETUP)
      throw new Error(
        'Restore the original OPAQUE_SERVER_SETUP in .dev.vars before starting.'
      )
    console.log('Using existing .dev.vars. Open /admin to set up or sign in.')
    process.exit(0)
  }
}
await ready
await writeFile(
  '.dev.vars',
  [
    'INKHERON_SETUP_KEY=' + randomBytes(32).toString('hex'),
    'OPAQUE_SERVER_SETUP=' + server.createSetup(),
    '',
  ].join('\n'),
  { flag: 'wx', mode: 0o600 }
)
console.log(
  'Local secrets created. Use INKHERON_SETUP_KEY from .dev.vars at /admin.'
)
