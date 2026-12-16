import MarkdownIt from 'markdown-it'
import { imageDisplay } from './images'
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
import css from 'highlight.js/lib/languages/css'
import python from 'highlight.js/lib/languages/python'
import xml from 'highlight.js/lib/languages/xml'
import { katex } from '@mdit/plugin-katex'

for (const [lang, definition] of Object.entries({
  javascript: js,
  typescript: ts,
  rust,
  sql,
  bash,
  java,
  json,
  python,
  css,
  xml,
}))
  hljs.registerLanguage(lang, definition)
const md = new MarkdownIt({
  html: false,
  linkify: false,
  typographer: false,
  highlight(code, language) {
    return code.length < 50000 && hljs.getLanguage(language)
      ? hljs.highlight(code, { language }).value
      : ''
  },
})
const image = md.renderer.rules.image!
md.renderer.rules.image = (tokens, i, options, env, renderer) => {
  const token = tokens[i]
  const { src, width } = imageDisplay(String(token.attrGet('src')))
  if (width) {
    token.attrSet('src', src)
    token.attrSet('width', width)
  }
  const caption = token.attrGet('title')
  const tag = image(tokens, i, options, env, renderer)
  return caption
    ? '<span class="captioned">' +
        tag +
        '<small>' +
        md.utils.escapeHtml(String(caption)) +
        '</small></span>'
    : tag
}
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

export function excerptText(source: string, query: string) {
  const needle = query.toLowerCase()
  const text = md
    .parse(source, {})
    .map(block => {
      if (needle && block.type === 'fence' && block.info.trim() === 'mermaid')
        return block.content
          .split('\n')
          .find(line => line.toLowerCase().includes(needle))
      if (block.type === 'inline')
        return (block.children ?? [])
          .filter(part => part.type !== 'image')
          .map(part =>
            part.type === 'softbreak' || part.type === 'hardbreak'
              ? ' '
              : part.content
          )
          .join('')
      return block.content
    })
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
  const at = text.toLowerCase().indexOf(needle)
  const before = at < 0 ? 0 : Array.from(text.slice(0, at)).length
  const from = Math.max(0, before - Math.min(45, 130 - query.length))
  const chars = Array.from(text).slice(from)
  return (
    (from ? '…' : '') +
    chars.slice(0, 130).join('') +
    (chars.length > 130 ? '…' : '')
  )
}
