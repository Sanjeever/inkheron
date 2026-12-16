import type { MarkdownIt } from 'markdown-it'
import {
  container,
  type MarkdownItContainerOptions,
} from '@mdit/plugin-container'
import { katex } from '@mdit/plugin-katex'

export const mathOptions = {
  trust: false,
  maxExpand: 500,
  maxSize: 20,
  throwOnError: false,
  output: 'htmlAndMathml',
} as const

export function extensions(md: MarkdownIt) {
  md.use(katex, mathOptions)
  md.use(container, { name: 'tip' })
  md.use(container, {
    name: 'details',
    openRenderer(tokens, i) {
      const title = md.utils.escapeHtml(tokens[i].info.trim().slice(7).trim())
      return '<details><summary>' + title + '</summary>'
    },
    closeRenderer: () => '</details>',
  } satisfies MarkdownItContainerOptions)
}
