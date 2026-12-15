import { structuredPatch } from 'diff'

export type DiffLine = {
  kind: 'context' | 'added' | 'removed'
  oldLine: number | null
  newLine: number | null
  text: string
  noNewline?: boolean
}

export function splitLines(lines: DiffLine[]) {
  const pairs: [DiffLine | null, DiffLine | null][] = []
  let right = 0
  for (const line of lines) {
    if (line.kind === 'context') {
      pairs.push([line, line])
      right = pairs.length
    } else if (line.kind === 'removed') {
      pairs.push([line, null])
    } else {
      // 新增行优先与本段的删除行配对，余下的行在左侧留空。
      if (right < pairs.length) pairs[right][1] = line
      else pairs.push([null, line])
      right++
    }
  }
  return pairs
}

export function revisionDiff(
  revision: string,
  draft: string,
  collapsed = true
) {
  if (revision === draft) return { hunks: [], added: 0, removed: 0 }
  // 两版都没有结尾换行时，追加段落不应把原来的末行算作替换。
  const suffix = !revision.endsWith('\n') && !draft.endsWith('\n') ? '\n' : ''
  const patch = structuredPatch(
    'revision',
    'draft',
    revision && revision + suffix,
    draft && draft + suffix,
    undefined,
    undefined,
    { context: collapsed ? 3 : Infinity, timeout: 80, maxEditLength: 2000 }
  )
  if (!patch) return undefined

  let added = 0
  let removed = 0
  let nextLine = 1
  const hunks = patch.hunks.map(hunk => {
    let oldLine = hunk.oldStart
    let newLine = hunk.newStart
    const omittedBefore = oldLine - nextLine
    const lines: DiffLine[] = []
    for (const line of hunk.lines) {
      // 文件末尾换行标记属于上一行，不占用行号。
      if (line[0] === '\\') {
        lines[lines.length - 1].noNewline = true
        continue
      }
      const insert = line[0] === '+'
      const remove = line[0] === '-'
      if (insert) added++
      if (remove) removed++
      lines.push({
        kind: insert ? 'added' : remove ? 'removed' : 'context',
        oldLine: insert ? null : oldLine++,
        newLine: remove ? null : newLine++,
        text: line.slice(1),
      })
    }
    nextLine = oldLine
    return { omittedBefore, lines }
  })
  return { hunks, added, removed }
}
