import {
  baseKeymap,
  chainCommands,
  lift,
  setBlockType,
  toggleMark,
  wrapIn,
} from 'prosemirror-commands'
import { closeHistory, history, undo, redo } from 'prosemirror-history'
import { keymap } from 'prosemirror-keymap'
import {
  liftListItem,
  splitListItem,
  wrapInList,
} from 'prosemirror-schema-list'
import {
  AllSelection,
  EditorState,
  Plugin,
  TextSelection,
  type Command,
} from 'prosemirror-state'
import { EditorView } from 'prosemirror-view'
import type { Node } from 'prosemirror-model'
import { render as renderMath } from 'katex'
import { mathOptions } from '../shared/markdown-extensions'
import { diagrams } from './diagrams'
import type { Locale } from '../shared/content'
import { words } from '../shared/ui'
import { visualSchema as schema, toSource } from './visual-document'
import 'prosemirror-view/style/prosemirror.css'

const { nodes, marks } = schema
export type Expression = {
  kind: 'math_inline' | 'math_block' | 'diagram'
  position?: number
}
function heading(level: number): Command {
  return (state, dispatch) => {
    const block = state.selection.$from.parent
    const active = block.type === nodes.heading && block.attrs.level === level
    return setBlockType(
      active ? nodes.paragraph : nodes.heading,
      active ? null : { level }
    )(state, dispatch)
  }
}
function list(type: typeof nodes.bullet_list): Command {
  return (state, dispatch) => {
    if (state.selection instanceof AllSelection) {
      const start = TextSelection.atStart(state.doc)
      const end = TextSelection.atEnd(state.doc)
      state = state.apply(
        state.tr.setSelection(TextSelection.between(start.$from, end.$to))
      )
    }
    const { $from } = state.selection
    for (let n = $from.depth; n > 0; n--) {
      const current = $from.node(n).type
      if (current !== nodes.bullet_list && current !== nodes.ordered_list)
        continue
      if (current === type)
        return liftListItem(nodes.list_item)(state, dispatch)
      dispatch?.(state.tr.setNodeMarkup($from.before(n), type, { tight: true }))
      return true
    }
    return wrapInList(type, { tight: true })(state, dispatch)
  }
}
const formatters: Record<string, Command> = {
  '**': toggleMark(marks.strong),
  '*': toggleMark(marks.em),
  '`': toggleMark(marks.code),
  '## ': heading(2),
  '### ': heading(3),
  '- ': list(nodes.bullet_list),
  '1. ': list(nodes.ordered_list),
  '> ': (state, dispatch) => {
    const { $from } = state.selection
    return (
      $from.depth > 1 && $from.node(-1).type === nodes.blockquote
        ? lift
        : wrapIn(nodes.blockquote)
    )(state, dispatch)
  },
  undo,
  redo,
}
export function formatVisual(view: EditorView, format: string) {
  formatters[format](view.state, view.dispatch)
  view.focus()
}

export function tableAtCell(state: EditorState) {
  const { $from } = state.selection
  if ($from.parent.type !== nodes.cell) return
  return { table: $from.node(-2), from: $from.before(-2), to: $from.after(-2) }
}

export function removeTable(
  state: EditorState,
  { from, to }: { from: number; to: number }
) {
  const tr = closeHistory(state.tr).replaceWith(
    from,
    to,
    nodes.paragraph.create()
  )
  return tr
    .setSelection(TextSelection.create(tr.doc, from + 1))
    .scrollIntoView()
}

const deleteEmptyTable: Command = (state, dispatch) => {
  if (!state.selection.empty) return false
  const range = tableAtCell(state)
  if (
    !range ||
    range.table.children.some(row =>
      row.children.some(cell => cell.content.size > 0)
    )
  )
    return false
  dispatch?.(removeTable(state, range))
  return true
}

function moveCell(direction: number, enter = false): Command {
  return (state, dispatch) => {
    const { $from } = state.selection
    if ($from.parent.type !== nodes.cell) return false
    const pos = direction > 0 ? $from.after() : $from.before()
    const selection = TextSelection.near(state.doc.resolve(pos), direction)
    if (selection.$from.parent === $from.parent) {
      if (!enter) return false
      const end = $from.after(-2)
      const tr = state.tr.insert(end, nodes.paragraph.create())
      dispatch?.(
        tr.setSelection(TextSelection.create(tr.doc, end + 1)).scrollIntoView()
      )
      return true
    }
    dispatch?.(state.tr.setSelection(selection).scrollIntoView())
    return true
  }
}

export function openVisual(
  host: HTMLElement,
  doc: Node,
  lang: Locale,
  change: (source: string) => void,
  upload: (files: File[]) => void,
  insert: (kind: 'link' | 'table') => void,
  editImage: (position: number) => void,
  editExpression: (request: Expression) => void
) {
  const t = words(lang)
  let cancelDiagrams: (() => void) | undefined
  let pending = false
  // 同一批新增的图表共用一个 Worker，普通输入无需重新渲染。
  function queueDiagrams() {
    if (pending) return
    pending = true
    queueMicrotask(() => {
      pending = false
      if (view.isDestroyed) return
      cancelDiagrams?.()
      cancelDiagrams = diagrams(view.dom)
    })
  }
  function expression(kind: Expression['kind']) {
    return (
      node: Node,
      _view: EditorView,
      getPos: () => number | undefined
    ) => {
      const dom = document.createElement('button')
      dom.type = 'button'
      dom.className = 'expression expression--' + kind.replace('_', '-')
      dom.setAttribute(
        'aria-label',
        kind === 'diagram'
          ? t('编辑流程图', 'Edit diagram')
          : t('编辑公式', 'Edit formula')
      )
      dom.onclick = () => {
        const position = getPos()
        if (position !== undefined) editExpression({ kind, position })
      }
      if (kind === 'diagram') {
        const pre = document.createElement('pre')
        const code = document.createElement('code')
        code.className = 'language-mermaid'
        code.textContent = node.attrs.source
        pre.appendChild(code)
        dom.appendChild(pre)
        queueDiagrams()
      } else {
        renderMath(node.attrs.source, dom, {
          ...mathOptions,
          displayMode: kind === 'math_block',
        })
      }
      return { dom, stopEvent: () => true, ignoreMutation: () => true }
    }
  }
  const state = EditorState.create({
    doc,
    plugins: [
      new Plugin({ view: () => ({ destroy: () => cancelDiagrams?.() }) }),
      history(),
      keymap({
        'Mod-b': formatters['**'],
        'Mod-i': formatters['*'],
        'Mod-e': formatters['`'],
        'Mod-Shift-m': () => {
          editExpression({ kind: 'math_inline' })
          return true
        },
        'Mod-Alt-2': formatters['## '],
        'Mod-Alt-3': formatters['### '],
        'Mod-Shift-8': formatters['- '],
        'Mod-Shift-7': formatters['1. '],
        'Mod-Shift-.': formatters['> '],
        'Mod-k': () => {
          insert('link')
          return true
        },
        'Mod-Alt-t': () => {
          insert('table')
          return true
        },
        'Mod-z': undo,
        'Mod-Shift-z': redo,
        'Mod-y': redo,
        Backspace: deleteEmptyTable,
        Delete: deleteEmptyTable,
        Tab: moveCell(1),
        'Shift-Tab': moveCell(-1),
        Enter: chainCommands(moveCell(1, true), splitListItem(nodes.list_item)),
        'Shift-Enter': (state, dispatch) => {
          if (state.selection.$from.parent.type !== nodes.paragraph)
            return false
          dispatch?.(
            state.tr
              .replaceSelectionWith(nodes.hard_break.create())
              .scrollIntoView()
          )
          return true
        },
      }),
      keymap(baseKeymap),
    ],
  })
  const view = new EditorView(host, {
    state,
    attributes: {
      class: 'prose visual',
      role: 'textbox',
      'aria-multiline': 'true',
      'aria-label': t('正文', 'Body'),
    },
    nodeViews: {
      math_inline: expression('math_inline'),
      math_block: expression('math_block'),
      diagram: expression('diagram'),
    },
    dispatchTransaction(tr) {
      view.updateState(view.state.apply(tr))
      if (tr.docChanged) change(toSource(view.state.doc))
    },
    handleDOMEvents: {
      click(_, event) {
        // 编辑标题时保持折叠块展开，避免点击移走输入光标。
        if (!(
          event.target instanceof HTMLElement && event.target.closest('summary')
        ))
          return false
        event.preventDefault()
        return true
      },
      // 部分软键盘只触发 beforeinput。
      beforeinput(view, event) {
        if (
          view.composing ||
          event.isComposing ||
          !event.cancelable ||
          (event.inputType !== 'deleteContentBackward' &&
            event.inputType !== 'deleteContentForward')
        )
          return false
        if (!deleteEmptyTable(view.state, view.dispatch)) return false
        event.preventDefault()
        return true
      },
    },
    handlePaste(_, event) {
      const files = event.clipboardData?.files
      if (!files?.length) return false
      upload(Array.from(files))
      return true
    },
    handleDrop(view, event) {
      const files = event.dataTransfer?.files
      if (!files?.length) return false
      const at = view.posAtCoords({ left: event.clientX, top: event.clientY })
      if (at)
        view.dispatch(
          view.state.tr.setSelection(
            TextSelection.near(view.state.doc.resolve(at.pos))
          )
        )
      upload(Array.from(files))
      return true
    },
    handleClickOn(_, __, node, pos) {
      if (node.type !== nodes.image) return false
      editImage(pos)
      return true
    },
    handleKeyDown(view, e) {
      const { from } = view.state.selection
      if (e.key !== 'Enter' || view.state.selection.empty) return false
      const kind = view.state.doc.nodeAt(from)?.type.name
      if (kind === 'image') editImage(from)
      else if (
        kind === 'math_inline' ||
        kind === 'math_block' ||
        kind === 'diagram'
      )
        editExpression({ kind, position: from })
      else return false
      return true
    },
  })
  return view
}
