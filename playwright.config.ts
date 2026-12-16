import { defineConfig } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { parseEnv } from 'node:util'
import { readFileSync } from 'node:fs'

const baseURL = 'http://127.0.0.1:8796'
const { OPAQUE_SERVER_SETUP } = parseEnv(readFileSync('.dev.vars', 'utf8'))
if (!OPAQUE_SERVER_SETUP)
  throw new Error('Run pnpm init:local before browser tests.')
process.env.TEST_SETUP_KEY = OPAQUE_SERVER_SETUP
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  timeout: 150000,
  workers: 1,
  use: {
    baseURL,
    channel: process.env.PLAYWRIGHT_CHANNEL,
    locale: 'en-US',
    viewport: { width: 1280, height: 850 },
  },
  webServer: [8796, 8798, 8799, 8800, 8801, 8802, 8803].map(port => {
    const directory = '.wrangler/test-' + randomUUID()
    return {
      command:
        'pnpm exec wrangler d1 migrations apply DB --local --persist-to ' +
        directory +
        ' && pnpm exec wrangler dev --config dist/server/wrangler.json --local --ip 127.0.0.1 --port ' +
        port +
        ' --persist-to ' +
        directory,
      url: 'http://127.0.0.1:' + port + '/api/v1/auth/status',
      timeout: 90000,
      reuseExistingServer: false,
    }
  }),
})
