import { useState } from 'react'
import type { SourceLink } from '../domain/sources'
import { Transcript } from './Transcript'

export function ClaimEvidence({ link, transcript }: { link: SourceLink; transcript: string }) {
  const [selected, select] = useState<number | null>(null)
  const { claims, sources } = link
  const focus = selected === null ? null : claims[selected]
  const gaps = claims.filter((c) => c.gap)
  const checks = sources.flatMap((span, i) =>
    focus && !focus.lines.includes(i)
      ? []
      : [
          {
            span,
            quote: transcript.slice(span.start, span.end),
            label:
              focus?.label ||
              claims
                .filter((c) => c.lines.includes(i))
                .map((c) => c.label)
                .join(' · ') ||
              'Related passage',
            explanation: '',
          },
        ],
  )
  return (
    <>
      {gaps.length > 0 ? (
        <div className="rd-gap">
          <strong>Evidence incomplete or conflicting</strong>
          {gaps.map((c, i) => (
            <p key={i}>{c.gap}</p>
          ))}
        </div>
      ) : (
        sources.length > 0 && (
          <p className="rd-reason">AI linked these passages. Check whether they support the full wording.</p>
        )
      )}
      {claims.length > 1 && (
        <div role="group" aria-label="Filter by claim" className="rd-filters">
          <button aria-pressed={selected === null} onClick={() => select(null)}>
            All passages
          </button>
          {claims.map((c, i) => (
            <button key={i} aria-pressed={selected === i} onClick={() => select(i)}>
              {c.label}
              {c.gap && ' · Check'}
            </button>
          ))}
        </div>
      )}
      <Transcript transcript={transcript} held={false} inspect checks={checks} />
      {!checks.length && (
        <p className="rd-reason">No passage linked. Open the full conversation to check this text.</p>
      )}
    </>
  )
}
