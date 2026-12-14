import MarkdownIt from 'markdown-it'
import {
  container,
  type MarkdownItContainerOptions,
} from '@mdit/plugin-container'
import hljs from 'highlight.js/lib/core'
import js from 'highlight.js/lib/languages/javascript'
import ts from 'highlight.js/lib/languages/typescript'
import rust from 'highlight.js/lib/languages/rust'
import sql from 'highlight.js/lib/languages/sql'
import bash from 'highlight.js/lib/languages/bash'
import java from 'highlight.js/lib/languages/java'
import json from 'highlight.js/lib/languages/json'
import { katex } from '@mdit/plugin-katex'

for (const [lang, definition] of Object.entries({
  javascript: js,
  typescript: ts,
  rust,
  sql,
  bash,
  java,
  json,
}))
  hljs.registerLanguage(lang, definition)
const md = new MarkdownIt({
  html: false,
  linkify: false,
  typographer: false,
  highlight(code, language) {
    return hljs.getLanguage(language)
      ? hljs.highlight(code, { language }).value
      : ''
  },
})
md.use(katex, {
  trust: false,
  maxExpand: 500,
  maxSize: 20,
  output: 'htmlAndMathml',
})
md.use(container, { name: 'tip' })
md.use(container, {
  name: 'details',
  openRenderer(tokens, i) {
    const t = tokens[i]
    const title = md.utils.escapeHtml(t.info.trim().slice(7).trim())
    return '<details><summary>' + title + '</summary>'
  },
  closeRenderer: () => '</details>',
} satisfies MarkdownItContainerOptions)
md.renderer.rules.heading_open = (tokens, i) => {
  const tag = tokens[i].tag
  return '<' + tag + ' id="section-' + i + '">'
}
export function render(source: string) {
  return md.render(source)
}
