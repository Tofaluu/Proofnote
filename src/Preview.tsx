import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Check, Copy, X } from 'lucide-react'
import { segments, unresolved } from './domain/review'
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
  const parts = segments(visit.note, issues, review)
  const open = unresolved(issues, review)
  const urgent = issues.some((i) => i.urgent)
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
        {urgent && (
          <p className="alert">
            Time-sensitive concern. Contact a clinician immediately. No one has been notified.
          </p>
        )}
        {issues.length > 0 && (
          <details open={!!open.length || urgent}>
            <summary>Review decisions</summary>
            {issues.map((i) => (
              <button key={i.id} onClick={() => close(i.id)}>
                <span>
                  {i.id}. {i.title}
                </span>
                <strong>{status(i, review[i.id])}</strong>
                <ArrowUpRight />
              </button>
            ))}
          </details>
        )}
        <label>
          <input type="checkbox" checked={diff} onChange={() => setDiff(!diff)} />
          Show changes
        </label>
        <article>
          {parts.map(({ text, issue }, i) => {
            if (!diff || !issue || !changed(issue.id)) return text
            return (
              <span key={i}>
                {issue.noteQuote && <del>{issue.noteQuote}</del>}
                <ins>{text}</ins>
              </span>
            )
          })}
        </article>
      </div>
      <footer>
        <p role="status">
          {copied ||
            (open.length
              ? 'Resolve open findings before copying.'
              : urgent
                ? 'Copy unavailable for urgent cases.'
                : 'Check the full text. Errors may remain.')}
        </p>
        <button className="primary" disabled={!!open.length || urgent} onClick={copy}>
          {copied === 'Draft copied' ? <Check /> : <Copy />}Copy draft
        </button>
      </footer>
    </dialog>
  )
}
