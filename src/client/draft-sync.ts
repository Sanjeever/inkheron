import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useBlocker } from '@tanstack/react-router'
import { del, set } from 'idb-keyval'
import { draft, type Draft, type Entry, type Locale } from '../shared/content'
import { api, explain } from './api'

type Options = {
  initial: Draft
  local?: Draft
  lang: Locale
  busy: boolean
  act: (action: () => Promise<void>) => void
  setError: (message: string) => void
}

export function useDraftSync({
  initial,
  local,
  lang,
  busy,
  act,
  setError,
}: Options) {
  const key = 'draft:' + initial.id
  const path = 'posts/' + initial.id
  const [meta, setMeta] = useState(initial as Partial<Entry>)
  const [recovery, setRecovery] = useState(
    initial.version > 0 ? local : undefined
  )
  const [conflict, setConflict] = useState(false)
  const [saving, setSaving] = useState(false)
  const [onDevice, setOnDevice] = useState(!!local)
  const [state, setState] = useState(() => ({
    data: draft.parse(initial),
    changed: initial.version === 0 && !!(local || initial.markdown),
  }))
  const { data, changed } = state
  const latest = useRef(state)
  const queue = useRef(Promise.resolve())

  // 输入回调和串行请求都需要立即读到最新草稿，无需等待下一次渲染。
  function replace(data: Draft, changed: boolean) {
    latest.current = { data, changed }
    setState(latest.current)
  }
  function edit(patch: Partial<Draft>) {
    replace({ ...latest.current.data, ...patch }, true)
    setOnDevice(false)
  }
  async function storeLocal(value: Draft) {
    await set(key, value)
    if (latest.current.data === value) setOnDevice(true)
  }
  async function sync() {
    if (recovery) throw new Error('conflict')
    const snapshot = latest.current
    const value = snapshot.data
    if (!snapshot.changed && value.version > 0) return
    setSaving(true)
    try {
      await storeLocal(value)
      if (!navigator.onLine) throw new Error('offline')
      const { version } = await api<{ version: number }>('posts', 'PUT', value)
      // 请求期间继续输入时，新内容沿用刚确认的版本号，仍需同步。
      const edited = latest.current !== snapshot
      replace({ ...latest.current.data, version }, edited)
      if (edited) await storeLocal(latest.current.data)
      else await del(key)
      setError('')
    } catch (error) {
      if (
        value.version &&
        error instanceof Error &&
        error.message === 'conflict'
      )
        setConflict(true)
      throw error
    } finally {
      setSaving(false)
    }
  }
  function save() {
    const pending = queue.current.then(sync)
    queue.current = pending.catch(error => setError(explain(lang, error)))
    return pending
  }
  async function compare() {
    const remote = await api<Entry>(path)
    const local = latest.current.data
    await set(key, local)
    const server = draft.parse(remote)
    setRecovery(local)
    replace(server, false)
    setMeta(remote)
    setConflict(false)
    return server.markdown
  }
  function loadLocal() {
    if (!recovery) return
    edit({ ...recovery, version: data.version })
    setRecovery(undefined)
  }
  async function discardLocal() {
    await del(key)
    setRecovery(undefined)
  }
  async function publish() {
    await save()
    const saved = latest.current
    if (saved.changed) throw new Error('conflict')
    const { version, draft_visibility, draft_publish_at } = saved.data
    await api(path + '/publish', 'POST', {
      version,
      visibility: draft_visibility,
      published_at: draft_publish_at ?? undefined,
    })
    const remote = await api<Entry>(path)
    setMeta(remote)
    if (saved === latest.current && remote.version === version)
      replace(draft.parse(remote), false)
  }
  async function withdraw() {
    await api(path + '/withdraw', 'POST')
    setMeta(await api<Entry>(path))
  }

  useBlocker({
    enableBeforeUnload: false,
    shouldBlockFn: async () => {
      if (busy || saving) return true
      if (!changed || recovery) return false
      try {
        await save()
        return latest.current.changed
      } catch (error) {
        setError(explain(lang, error))
        return true
      }
    },
  })
  const saveLocal = useEffectEvent(() => {
    storeLocal(latest.current.data).catch(() =>
      setError(explain(lang, new Error('local')))
    )
  })
  const autosave = useEffectEvent(() => act(save))
  useEffect(() => {
    if (!changed || recovery) return
    const local = setTimeout(saveLocal, 300)
    const cloud = conflict ? undefined : setTimeout(autosave, 5000)
    window.addEventListener('pagehide', saveLocal)
    return () => {
      clearTimeout(local)
      clearTimeout(cloud)
      window.removeEventListener('pagehide', saveLocal)
    }
  }, [changed, data, recovery, conflict])
  useEffect(() => {
    if (!changed || recovery || conflict) return
    const online = () => {
      if (navigator.onLine) autosave()
    }
    const interval = setInterval(online, 30000)
    window.addEventListener('online', online)
    return () => {
      clearInterval(interval)
      window.removeEventListener('online', online)
    }
  }, [changed, recovery, conflict])

  return {
    data,
    meta,
    path,
    changed,
    onDevice,
    saving,
    recovery,
    conflict,
    current: () => latest.current.data,
    edit,
    save,
    compare,
    loadLocal,
    discardLocal,
    publish,
    withdraw,
  }
}
