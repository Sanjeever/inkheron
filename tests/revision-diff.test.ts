import { expect, it } from 'vitest'
import { revisionDiff, splitLines } from '../src/client/revision-diff'

it('keeps three lines of Markdown on each side of a replacement', () => {
  const old = '前文\n## 示例\n\n    code\n旧段落\n\n下文\n结尾\n后记'
  const diff = revisionDiff(old, old.replace('旧段落', '新段落\n补充'))!
  expect(diff).toMatchObject({ added: 2, removed: 1 })
  expect(diff.hunks).toHaveLength(1)
  const [hunk] = diff.hunks
  expect(hunk.omittedBefore).toBe(1)
  expect(hunk.lines.map(l => [l.kind, l.oldLine, l.newLine, l.text])).toEqual([
    ['context', 2, 2, '## 示例'],
    ['context', 3, 3, ''],
    ['context', 4, 4, '    code'],
    ['removed', 5, null, '旧段落'],
    ['added', null, 5, '新段落'],
    ['added', null, 6, '补充'],
    ['context', 6, 7, ''],
    ['context', 7, 8, '下文'],
    ['context', 8, 9, '结尾'],
  ])
})

it('merges touching context and counts the gap when changes move apart', () => {
  const compare = (gap: number) => {
    const middle = 'line\n'.repeat(gap)
    return revisionDiff('old\n' + middle, middle + 'new\n')!.hunks
  }
  expect(compare(6)).toHaveLength(1)
  const split = compare(7)
  expect(split).toHaveLength(2)
  expect(split[1].omittedBefore).toBe(1)
  expect(split[1].lines[0]).toMatchObject({ oldLine: 6, newLine: 5 })
  expect(split[1].lines.at(-1)).toMatchObject({ oldLine: null, newLine: 8 })
})

it('expands the beginning, middle and end without changing the edit counts', () => {
  const context = 'unchanged\n'.repeat(9)
  const old = [context, context, context].join('old\n')
  const draft = old.replaceAll('old\n', 'new\n')
  const compact = revisionDiff(old, draft)!
  const full = revisionDiff(old, draft, false)!
  expect(compact.hunks).toHaveLength(2)
  expect(full).toMatchObject({ added: 2, removed: 2 })
  expect(full.hunks).toHaveLength(1)
  expect(full.hunks[0].omittedBefore).toBe(0)
  const lines = full.hunks[0].lines
  expect(lines).toHaveLength(31)
  expect(lines[0].oldLine).toBe(1)
  expect(lines.at(-1)?.newLine).toBe(29)
})

it('counts blank lines and handles either side being empty', () => {
  const body = '\ntext\n'
  expect(revisionDiff('', body)).toMatchObject({
    added: 2,
    removed: 0,
    hunks: [
      {
        lines: [
          { newLine: 1, text: '' },
          { newLine: 2, text: 'text' },
        ],
      },
    ],
  })
  expect(revisionDiff(body, '')).toMatchObject({
    added: 0,
    removed: 2,
    hunks: [
      {
        lines: [
          { oldLine: 1, text: '' },
          { oldLine: 2, text: 'text' },
        ],
      },
    ],
  })
  expect(revisionDiff(body, body)).toEqual({ added: 0, removed: 0, hunks: [] })
})

it('keeps the previous final line as context when appending a paragraph', () => {
  const diff = revisionDiff('末行', '末行\n\n补记')!
  expect(diff).toMatchObject({ added: 2, removed: 0 })
  expect(diff.hunks[0].lines.map(l => l.kind)).toEqual([
    'context',
    'added',
    'added',
  ])
})

it('marks a changed final newline without counting it as another edit', () => {
  const diff = revisionDiff('end', 'end\n')!
  expect(diff).toMatchObject({ added: 1, removed: 1 })
  expect(diff.hunks[0].lines).toMatchObject([
    { kind: 'removed', noNewline: true },
    { kind: 'added' },
  ])
  expect(revisionDiff('a', 'b')!.hunks[0].lines).toHaveLength(2)
})

it('aligns replacements and leaves gaps on the shorter side of each edit', () => {
  const diff = revisionDiff('A\nB\nC\nD\nE', 'X\nC\nY\nZ\nE')!
  const pairs = splitLines(diff.hunks[0].lines)
  expect(pairs.map(([left, right]) => [left?.text, right?.text])).toEqual([
    ['A', 'X'],
    ['B', undefined],
    ['C', 'C'],
    ['D', 'Y'],
    [undefined, 'Z'],
    ['E', 'E'],
  ])
})

it('signals a full replacement when the edit limit is exceeded', () => {
  expect(revisionDiff('', 'line\n'.repeat(2001))).toBeUndefined()
})
