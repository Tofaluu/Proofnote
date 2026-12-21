import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Check, Copy, X } from 'lucide-react'
import { segments, unresolved } from './domain/review'
import type { Issue, Review, Visit } from './domain/types'
import { pending, status } from './ui/Finding'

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
  const next = open.find((i) => i.urgent) ?? open[0]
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
            AI priority flag. Review the source now. Copying is off and no alert was sent.
          </p>
        )}
        {issues.length > 0 && (
          <details open={urgent || (count === 0 && open.length > 0)}>
            <summary>Review decisions</summary>
            {issues.map((i) => (
              <button key={i.id} onClick={() => close(i.id)} data-open={i.urgent || pending(review[i.id])}>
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
        ) : (
          <p role="status">
            {copied ||
              (urgent ? 'Priority flag remains in effect.' : 'Check the full text. Errors may remain.')}
          </p>
        )}
        <button className="primary" disabled={!!open.length || urgent} onClick={copy}>
          {copied === 'Draft copied' ? <Check /> : <Copy />}Copy draft
        </button>
      </footer>
    </dialog>
  )
}
