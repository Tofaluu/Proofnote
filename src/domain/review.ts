import type { Analysis, Issue, Review, Span, Visit } from './types.ts'

// The model supplies quotes, never trusted offsets. A repeated quote is ambiguous.
function locate(text: string, quote: string): Span | null {
  if (!quote.trim()) return null
  const start = text.indexOf(quote)
  if (start === -1 || text.indexOf(quote, start + 1) !== -1) return null
  const end = start + quote.length
  if (splitsToken(text, start) || splitsToken(text, end)) return null
  return { start, end }
}

// Exact substrings can still be fragments of words or numbers (5 inside 15 or 0.5).
function splitsToken(text: string, offset: number) {
  const left = text.slice(0, offset)
  const right = text.slice(offset)
  return (
    (/[\p{L}\p{N}\p{M}]$/u.test(left) && /^[\p{L}\p{N}\p{M}]/u.test(right)) ||
    (/\d[.,/]$/.test(left) && /^\d/.test(right)) ||
    (/\d$/.test(left) && /^[.,/]\d/.test(right))
  )
}

function anchor(note: string, finding: Analysis['findings'][number]): Span | null {
  if (finding.kind !== 'omission') return locate(note, finding.noteQuote.trim())
  const at = finding.afterQuote === '' ? note.length : locate(note, finding.afterQuote)?.end
  return at === undefined ? null : { start: at, end: at }
}

export function ground(visit: Visit, analysis: Analysis): Issue[] {
  const issues: Issue[] = analysis.findings.map((f) => {
    const span = anchor(visit.note, f)
    const checks = f.checks.map((check) => ({
      ...check,
      span: locate(visit.transcript, check.quote),
    }))
    let blocked: string | null = null
    if (f.urgent) blocked = 'Check the discrepancy now. No alert was sent. Copying stays off for this visit.'
    else if (!span) blocked = 'No unique match in the note. Check the original wording.'
    else if (f.kind === 'unsupported') blocked = 'No support established. Check the source record.'
    else if (f.kind === 'uncertain')
      blocked = 'Unclear in the conversation. Preserve the uncertainty or seek clarification.'
    else if (!checks.length || checks.some((c) => !c.span))
      blocked = 'Evidence missing or repeated. Verify the transcript manually.'
    else if (!f.suggestion.trim() || f.suggestion.trim() === f.noteQuote.trim())
      blocked = 'No usable correction. Review manually.'
    // A person may write their own text only at a safe, unique note location.
    const canRewrite = !!span && !f.urgent && (!blocked || f.kind !== 'omission')
    return { ...f, id: 0, span, checks, blocked, canRewrite }
  })
  issues.sort((a, b) => (a.span?.start ?? Infinity) - (b.span?.start ?? Infinity))

  // Never let two model edits silently overwrite each other. A zero-length insertion
  // at the end of a replacement is safe; two insertions at one point need review.
  const spans = issues.map((issue) => issue.span)
  for (const [i, issue] of issues.entries()) {
    issue.id = i + 1
    const a = spans[i]
    if (!a) continue
    for (let j = i + 1; j < issues.length; j++) {
      const b = spans[j]
      const other = issues[j]
      if (!b || (b.start >= a.end && b.start !== a.start)) break
      const reason = 'Overlapping edits. Compare both findings before editing the original separately.'
      issue.blocked ??= reason
      other.blocked ??= reason
      issue.canRewrite = other.canRewrite = false
      // Both stay visible in the queue. Only one can mark this passage in the document.
      other.span = null
    }
  }
  for (const issue of issues) if (issue.blocked) issue.suggestion = ''
  return issues
}

export type Segment = { text: string; issue?: Issue }

export function segments(note: string, issues: Issue[], review: Review): Segment[] {
  const parts: Segment[] = []
  let cursor = 0
  for (const issue of issues) {
    if (!issue.span) continue
    const { start, end } = issue.span
    if (start > cursor) parts.push({ text: note.slice(cursor, start) })
    const decision = review[issue.id]
    let text = note.slice(start, end)
    if (
      (decision?.action === 'apply' && !issue.blocked) ||
      (decision?.action === 'edit' && issue.canRewrite)
    ) {
      const replacement = decision.action === 'apply' ? issue.suggestion : decision.text
      if (replacement.trim()) {
        text = replacement.trim()
        if (start === end) {
          if (start && !/\s/.test(note[start - 1])) text = ' ' + text
          if (end < note.length && !/\s/.test(note[end])) text += ' '
        }
      }
    }
    parts.push({ text, issue })
    cursor = end
  }
  parts.push({ text: note.slice(cursor) })
  return parts
}

export function unresolved(issues: Issue[], review: Review) {
  return issues.filter(({ id }) => !review[id] || review[id]?.action === 'defer')
}
