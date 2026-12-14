import { writeFile } from 'node:fs/promises'
import { randomBytes } from 'node:crypto'
import { ready, server } from '@serenity-kit/opaque'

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
