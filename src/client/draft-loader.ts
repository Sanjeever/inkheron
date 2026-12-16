import { useEffect, useState } from 'react'
import { useNavigate, useRouter, useSearch } from '@tanstack/react-router'
import { entries, get } from 'idb-keyval'
import {
  makeDraft,
  type Draft,
  type Entry,
  type Locale,
} from '../shared/content'
import { api, explain } from './api'

declare module '@tanstack/react-router' {
  interface HistoryState {
    fromList?: boolean
    blank?: Pick<Draft, 'id' | 'content_id' | 'kind' | 'locale'>
  }
}

export type LocalDraft = Pick<
  Draft,
  'id' | 'kind' | 'locale' | 'title' | 'tags' | 'slug'
>
export function useDraftLoader(
  authenticated: boolean,
  lang: Locale,
  setError: (message: string) => void
) {
  const [locals, setLocals] = useState<LocalDraft[]>([])
  const { tab = 'post', edit } = useSearch({ from: '/admin' })

  const navigate = useNavigate({ from: '/admin' })
  const router = useRouter()
  const kind = tab === 'post' || tab === 'page'
  const editorId = kind ? edit : undefined
  const [active, setActive] = useState<{ initial: Draft; local?: Draft }>()
  function openDraft(target: string | Draft) {
    if (typeof target === 'string') {
      void navigate({
        search: { tab, edit: target },
        state: { fromList: true },
      })
      return
    }
    const { id, content_id, kind, locale } = target
    setActive({ initial: target })
    void navigate({
      search: { tab, edit: id },
      state: { fromList: true, blank: { id, content_id, kind, locale } },
    })
  }
  function closeEditor() {
    if (router.history.location.state.fromList) router.history.back()
    else void navigate({ search: { tab }, replace: true })
  }
  useEffect(() => {
    if (!authenticated) {
      setLocals([])
      return
    }
    if (editorId) return
    let current = true
    entries<string, Draft>()
      .then(local => {
        if (current)
          setLocals(
            local
              .filter(
                ([key, item]) => key.startsWith('draft:') && !item.version
              )
              .map(([, { id, kind, locale, title, tags, slug }]) => ({
                id,
                kind,
                locale,
                title,
                tags,
                slug,
              }))
          )
      })
      .catch(() => {
        if (current) setError(explain(lang, new Error('localRead')))
      })
    return () => {
      current = false
    }
  }, [authenticated, editorId])
  useEffect(() => {
    if (!authenticated || !editorId) {
      setActive(undefined)
      return
    }
    if (active?.initial.id === editorId) return
    let current = true
    setError('')
    async function load(id: string) {
      const local = await get<Draft>('draft:' + id).catch(() => {
        throw new Error('localRead')
      })
      const blank = router.history.location.state.blank
      const initial =
        local?.version === 0
          ? local
          : await api<Entry>('posts/' + id).catch(e => {
              if (
                !local &&
                blank?.id === id &&
                e instanceof Error &&
                e.message === 'missing'
              ) {
                return {
                  ...makeDraft(blank.locale, blank.kind, blank.content_id),
                  id,
                }
              }
              throw e
            })
      if (
        initial.kind !== tab ||
        ('trashed_at' in initial && initial.trashed_at)
      )
        throw new Error('missing')
      if (current) setActive({ initial, local })
    }
    load(editorId).catch(e => {
      if (current) setError(explain(lang, e))
    })
    return () => {
      current = false
    }
  }, [editorId, tab, authenticated])
  return { locals, active, openDraft, closeEditor, editorId }
}
