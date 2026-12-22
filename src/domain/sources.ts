import type { Span, Visit } from './types.ts'

export type LinkedClaim = { label: string; lines: number[]; gap: string | null }
export type SourceLink = Span & { sources: Span[]; claims: LinkedClaim[] }

// Positions refer to the untouched documents, never to the edited working copy.
export function sentences(text: string): Span[] {
  const segmenter = new Intl.Segmenter('en', { granularity: 'sentence' })
  return [...segmenter.segment(text)].flatMap(({ index, segment }) => {
    const start = index + segment.length - segment.trimStart().length
    return segment.trim() ? [{ start, end: start + segment.trim().length }] : []
  })
}

export function turns(text: string): Span[] {
  return [...text.matchAll(/[^\r\n]+/g)].flatMap((m) => {
    const start = m.index + m[0].length - m[0].trimStart().length
    return m[0].trim() ? [{ start, end: start + m[0].trim().length }] : []
  })
}

export function linkSources(
  visit: Visit,
  rows: { id: number; facts: { sources: number[]; claim?: string; status?: string; reason?: string }[] }[],
): SourceLink[] {
  const lines = turns(visit.transcript)
  const byId = new Map(rows.map((row) => [row.id, row.facts]))
  return sentences(visit.note).map((span, i) => {
    const facts = byId.get(i + 1) ?? []
    const refs = [...new Set(facts.flatMap((f) => f.sources))]
      .filter((n) => lines[n - 1])
      .sort((a, b) => a - b)
    const sources = refs.map((n) => lines[n - 1])
    const claims = facts.map((f) => ({
      label: f.claim ?? '',
      lines: refs.flatMap((n, j) => (f.sources.includes(n) ? [j] : [])),
      gap: f.status === 'supported' ? null : f.reason || 'Check the full conversation.',
    }))
    return { ...span, sources, claims }
  })
}
