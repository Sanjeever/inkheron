import { useState } from 'react'
import type { Locale } from '../shared/content'
import { explain } from './api'

export function useAdminAction(lang: Locale) {
  const [error, setError] = useState('')
  function run(fn: () => Promise<void>) {
    setError('')
    fn().catch(e => setError(explain(lang, e)))
  }
  return { error, setError, run }
}
