import { expect, it } from 'vitest'
import { editorStatus } from '../src/client/editor-status'
import { makeDraft } from '../src/shared/content'

const data = { ...makeDraft('en'), version: 2 }
const meta = {
  path: '/posts/rain',
  published_version: 2,
  published_at: 100,
  visibility: 'public',
}
const saved = { data, meta, saving: false, changed: false, onDevice: false }

it('keeps the live link separate from unpublished visibility changes', () => {
  const edited = {
    ...saved,
    data: { ...data, version: 3, draft_visibility: 'private' as const },
  }
  expect(editorStatus(edited, 'zh-CN')).toEqual({
    status: '修改已保存，尚未发布',
    livePath: meta.path,
    publishLabel: '保存为仅自己可见',
  })
  const privatePost = {
    ...edited,
    meta: { ...meta, published_version: 3, visibility: 'private' },
  }
  expect(editorStatus(privatePost, 'en')).toEqual({
    status: 'Only me',
    livePath: null,
    publishLabel: null,
  })
})

it('shows a scheduled link only once publication time arrives', () => {
  const scheduled = { ...saved, data: { ...data, draft_publish_at: 100 } }
  expect(editorStatus(scheduled, 'en', 99)).toEqual({
    status: 'Scheduled',
    livePath: null,
    publishLabel: null,
  })
  expect(editorStatus(scheduled, 'en', 100)).toEqual({
    status: 'Published',
    livePath: meta.path,
    publishLabel: null,
  })
})

it('offers publication again for local edits to a published version', () => {
  const local = { ...saved, changed: true, onDevice: true }
  expect(editorStatus(local, 'en')).toEqual({
    status: 'Saved on this device',
    livePath: meta.path,
    publishLabel: 'Publish changes · Public',
  })
  expect(editorStatus({ ...local, saving: true }, 'en').status).toBe('Syncing')
})
