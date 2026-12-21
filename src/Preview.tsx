import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Check, Copy, X } from 'lucide-react'
import { pending, segments, unresolved } from './domain/review'
import type { Issue, Review, Visit } from './domain/types'
import { status } from './ui/Finding'

type Props = {
  visit: Visit
  issues: Issue[]
  review: Review
  close: (id?: number) => void
}

export function Preview({ visit, issues, review, close }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [copied, setCopied] = useState('')
  const [diff, setDiff] = useState(true)
  const [compared, setCompared] = useState(false)
  const parts = segments(visit.note, issues, review)
  const open = unresolved(issues, review)
  const urgent = open.find((i) => i.urgent)
  const next = urgent ?? open[0]
  const changed = (id: number) => ['apply', 'edit'].includes(review[id]?.action ?? '')
  const count = issues.filter((i) => changed(i.id)).length

  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])

  async function copy() {
    try {
      await navigator.clipboard.writeText(parts.map((p) => p.text).join(''))
      setCopied('Draft copied')
    } catch {
      setDiff(false)
      setCopied('Select and copy the text manually.')
    }
  }

  return (
    <dialog ref={dialog} className="preview" aria-label="Note preview" onCancel={() => close()}>
      <header>
        <h2>Note preview</h2>
        <button aria-label="Close preview" onClick={() => close()}>
          <X />
        </button>
      </header>
      <div className="preview-scroll">
        <p>
          {count} {count === 1 ? 'change' : 'changes'} · {open.length} open · Nothing filed
        </p>
        {issues.some((i) => i.urgent) && (
          <p className="alert">
            {urgent
              ? 'Priority flag open. Check the source now. Copying is off.'
              : 'Priority edits were written manually. Recheck them before copying.'}{' '}
            No alert was sent.
          </p>
        )}
        {issues.length > 0 && (
          <details open={!!urgent || (count === 0 && open.length > 0)}>
            <summary>Review decisions</summary>
            {issues.map((i) => (
              <button key={i.id} onClick={() => close(i.id)} data-open={pending(i, review[i.id])}>
                <span>
                  {i.id}. {i.urgent && 'Priority · '}
                  {i.title}
                </span>
                <strong>{status(i, review[i.id])}</strong>
                <ArrowUpRight />
              </button>
            ))}
          </details>
        )}
        <details className="source">
          <summary>Full conversation · Check unflagged text too</summary>
          <div tabIndex={0}>{visit.transcript}</div>
        </details>
        {count > 0 && (
          <label>
            <input type="checkbox" checked={diff} onChange={() => setDiff(!diff)} /> Show changes
          </label>
        )}
        <article>
          {parts.map(({ text, issue }, i) => {
            if (!diff || !issue || !changed(issue.id)) return text
            return (
              <span key={i} className="revision">
                {issue.span && issue.noteQuote && (
                  <del>{visit.note.slice(issue.span.start, issue.span.end)}</del>
                )}
                <ins>{text}</ins>
              </span>
            )
          })}
        </article>
      </div>
      <footer>
        {next ? (
          <button className="resume" onClick={() => close(next.id)}>
            Review finding {next.id} <ArrowUpRight />
          </button>
        ) : copied ? (
          <p role="status">{copied}</p>
        ) : (
          <label>
            <input type="checkbox" checked={compared} onChange={(e) => setCompared(e.target.checked)} />I
            compared the full note with the transcript.
          </label>
        )}
        <button className="primary" disabled={!!open.length || !compared} onClick={copy}>
          {copied === 'Draft copied' ? <Check /> : <Copy />}Copy draft
        </button>
      </footer>
    </dialog>
  )
}
