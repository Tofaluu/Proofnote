import type { Analysis, Decision, Issue, Review, Span, Visit } from './types.ts'

// The model supplies quotes, never trusted offsets. A repeated quote is ambiguous.
export function locate(text: string, quote: string): Span | null {
  if (!quote.trim() || /\p{Surrogate}/u.test(quote)) return null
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
    // Include leading decimals, negative values, fractions and ranges in the quote.
    (/[.,．٫−+\p{Dash_Punctuation}]$/u.test(left) && /^\p{Nd}/u.test(right)) ||
    (/\p{Nd}[/⁄:]\s*$/u.test(left) && /^\p{Nd}/u.test(right)) ||
    (/\p{Nd}$/u.test(left) && /^[.,．٫−+/⁄:\p{Dash_Punctuation}]\p{Nd}/u.test(right))
  )
}

function anchor(note: string, finding: Analysis['findings'][number]): Span | null {
  if (finding.kind !== 'omission') return locate(note, finding.noteQuote.trim())
  const at = finding.afterQuote === '' ? note.length : locate(note, finding.afterQuote)?.end
  if (at === undefined) return null
  // A complete sentence may only be inserted at a line or sentence boundary.
  const endOfLine = /^[ \t]*(?:\r?\n|$)/.test(note.slice(at))
  const endOfSentence = /[.!?。！？]["’”)]?$/u.test(note.slice(0, at)) && /^\s/u.test(note.slice(at))
  return endOfLine || endOfSentence ? { start: at, end: at } : null
}

const heldEdit = {
  certainty: 'The suggested edit may overstate what was said. Check the degree of certainty.',
  lost: 'The suggested edit may leave out a supported detail. Check the full sentence.',
  changed: 'The suggested edit may introduce a different fact. Compare the source before rewriting.',
  unclear: 'The transcript does not settle every change. Check the original for details the edit could lose.',
  unavailable: 'The second check was unavailable. Review the evidence and write your own correction.',
}

export function ground(visit: Visit, analysis: Analysis): Issue[] {
  const issues: Issue[] = analysis.findings.map((f) => {
    const span = anchor(visit.note, f)
    const checks = f.checks.map((check) => ({
      ...check,
      span: locate(visit.transcript, check.quote),
    }))
    let blocked: string | null = null
    if (!span) blocked = 'No unique match in the note. Check the original wording.'
    else if (f.kind === 'unsupported') blocked = 'No support established. Check the source record.'
    else if (f.kind === 'uncertain')
      blocked = 'Unclear in the conversation. Preserve the uncertainty or seek clarification.'
    else if (!checks.length || checks.some((c) => !c.span))
      blocked = 'Evidence missing or repeated. Verify the transcript manually.'
    const canRewrite = !!span && (!blocked || (!f.urgent && f.kind !== 'omission'))
    if (f.urgent) blocked ??= 'Write and verify your own correction. Acknowledging alone keeps copying off.'
    if (!blocked && f.hold) blocked = heldEdit[f.hold]
    if (!blocked && (!f.suggestion.trim() || f.suggestion.trim() === f.noteQuote.trim()))
      blocked = 'No usable correction. Review manually.'
    // A generated title can repeat a dangerous denial as if it were true.
    const title = f.urgent ? 'Verify against the transcript · ' + f.title : f.title
    return { ...f, title, id: 0, span, checks, blocked, canRewrite }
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

export type Segment = { text: string; start: number; issue?: Issue }

export function segments(note: string, issues: Issue[], review: Review): Segment[] {
  const parts: Segment[] = []
  let cursor = 0
  for (const issue of issues) {
    if (!issue.span) continue
    const { start, end } = issue.span
    if (start > cursor) parts.push({ text: note.slice(cursor, start), start: cursor })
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
    parts.push({ text, issue, start })
    cursor = end
  }
  parts.push({ text: note.slice(cursor), start: cursor })
  return parts
}

// Compare normalized copies only. Keep the actual note and replacement untouched.
export function wordingChanged(original: string, replacement: string) {
  const normalized = (s: string) =>
    s
      .normalize()
      .replace(/\p{Default_Ignorable_Code_Point}/gu, '')
      .replace(/\s+/gu, ' ')
      .trim()
  const text = normalized(replacement)
  return text.length > 0 && text !== normalized(original)
}

export function pending(issue: Issue, decision?: Decision) {
  if (!decision || decision.action === 'defer') return true
  if (!issue.urgent) return false
  return !issue.canRewrite || decision.action !== 'edit' || !wordingChanged(issue.noteQuote, decision.text)
}

export function unresolved(issues: Issue[], review: Review) {
  return issues.filter((issue) => pending(issue, review[issue.id]))
}
