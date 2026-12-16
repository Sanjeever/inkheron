import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { syntaxHighlighting } from '@codemirror/language'
import { classHighlighter } from '@lezer/highlight'
import { EditorView, keymap, type KeyBinding } from '@codemirror/view'
import { cursorDocEnd, cursorDocStart } from '@codemirror/commands'
import { minimalSetup } from 'codemirror'

export function openSource(
  parent: HTMLElement,
  id: string,
  doc: string,
  shortcuts: KeyBinding[],
  onChange: (value: string) => void,
  pasteImage: (files: File[]) => void
) {
  const view = new EditorView({
    parent,
    doc,
    extensions: [
      keymap.of([
        { key: 'Ctrl-End', run: cursorDocEnd },
        { key: 'Ctrl-Home', run: cursorDocStart },
        ...shortcuts,
      ]),
      minimalSetup,
      syntaxHighlighting(classHighlighter),
      markdown({ base: markdownLanguage }),
      EditorView.lineWrapping,
      EditorView.contentAttributes.of({ 'aria-label': 'Markdown' }),
      EditorView.updateListener.of(event => {
        if (event.docChanged) onChange(event.state.doc.toString())
      }),
      EditorView.domEventHandlers({
        paste(e) {
          if (!e.clipboardData?.files.length) return false
          e.preventDefault()
          pasteImage(Array.from(e.clipboardData.files))
          return true
        },
        drop(e, view) {
          if (!e.dataTransfer?.files.length) return false
          e.preventDefault()
          const anchor = view.posAtCoords({ x: e.clientX, y: e.clientY })
          if (anchor !== null) view.dispatch({ selection: { anchor } })
          pasteImage(Array.from(e.dataTransfer.files))
          return true
        },
      }),
    ],
  })
  const cursor = 'cursor:' + id
  const pos = Number(sessionStorage.getItem(cursor))
  if (pos > 0 && pos <= view.state.doc.length)
    view.dispatch({ selection: { anchor: pos }, scrollIntoView: true })
  const remember = () =>
    sessionStorage.setItem(cursor, String(view.state.selection.main.head))
  window.addEventListener('pagehide', remember)
  return {
    view,
    destroy() {
      remember()
      window.removeEventListener('pagehide', remember)
      view.destroy()
    },
  }
}
