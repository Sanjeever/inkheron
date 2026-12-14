import { defineConfig } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { parseEnv } from 'node:util'
import { readFileSync } from 'node:fs'

const directory = '.wrangler/test-' + randomUUID()
const baseURL = 'http://127.0.0.1:8796'
const { INKHERON_SETUP_KEY } = parseEnv(readFileSync('.dev.vars', 'utf8'))
if (!INKHERON_SETUP_KEY)
  throw new Error('Run pnpm init:local before browser tests.')
process.env.TEST_SETUP_KEY = INKHERON_SETUP_KEY
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  timeout: 90000,
  workers: 1,
  use: {
    baseURL,
    channel: process.env.PLAYWRIGHT_CHANNEL,
    locale: 'en-US',
    viewport: { width: 1280, height: 850 },
  },
  webServer: {
    command:
      'pnpm exec wrangler d1 migrations apply DB --local --persist-to ' +
      directory +
      ' && pnpm exec wrangler dev --config dist/server/wrangler.json --local --ip 127.0.0.1 --port 8796 --persist-to ' +
      directory,
    url: baseURL + '/api/v1/auth/status',
    timeout: 90000,
    reuseExistingServer: false,
  },
})
