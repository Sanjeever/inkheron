import { existsSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { cloudflare } from '@cloudflare/vite-plugin'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'

// Cloudflare 插件监听 Wasm，重复写入会触发 Vite 无限重启。
function emitIfChanged(path: string, data: Buffer | string) {
  if (existsSync(path) && readFileSync(path).equals(Buffer.from(data))) return
  writeFileSync(path, data)
}

// Workers 禁用运行时编译 Wasm。保留库的绑定代码，改用构建时静态模块。
function opaqueWorker() {
  const source = readFileSync(
    'node_modules/@serenity-kit/opaque/esm/index.js',
    'utf8'
  )
  const bytes = source.match(/_loadWasmModule\(0, null, '([^']+)'/)?.[1]
  if (!bytes || !source.includes('module_or_path: wasmData()')) {
    throw new Error(
      'Unsupported OPAQUE distribution. Check the Wasm entry point.'
    )
  }
  const directory = resolve('.tanstack/opaque')
  mkdirSync(directory, { recursive: true })
  emitIfChanged(resolve(directory, 'opaque.wasm'), Buffer.from(bytes, 'base64'))
  const entry = resolve(directory, 'server.mjs')
  emitIfChanged(
    entry,
    "import binary from './opaque.wasm'\n" +
      source.replace('module_or_path: wasmData()', 'module_or_path: binary')
  )
  return entry
}

const commit = process.env.WORKERS_CI_COMMIT_SHA
export default defineConfig({
  define: {
    'import.meta.env.INKHERON_BUILD': JSON.stringify(
      commit ? { commit, time: new Date().toISOString() } : null
    ),
  },
  resolve: { alias: { 'opaque-worker': opaqueWorker() } },
  plugins: [
    cloudflare({
      viteEnvironment: { name: 'ssr' },
      persistState: {
        path: process.env.INKHERON_STATE_DIR || '.wrangler/blog',
      },
    }),
    tanstackStart(),
    react(),
    tailwindcss(),
  ],
})
