import * as Diff from 'diff'

export function createRevisionDiff(prev: string, next: string): string {
  if (prev === next) return ''
  return Diff.createPatch('article', prev, next, '', '')
}
