import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Check, Copy, X } from 'lucide-react'
import { pending, segments, unresolved } from './domain/review'
import type { Analysis, Issue, Review, Visit } from './domain/types'
import { checkManual, liveReview, warningFor } from './live'
import { noteLimit } from './domain/input'
import { status } from './ui/Finding'

type Props = {
  canRun: boolean
  replace: (next: Visit, result: Analysis) => void
  visit: Visit
  issues: Issue[]
  review: Review
  close: (id?: number) => void
}

export function Preview({ visit, issues, review, close, canRun, replace }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [copied, setCopied] = useState('')
  const [diff, setDiff] = useState(true)
  const [compared, setCompared] = useState(false)
  const parts = segments(visit.note, issues, review)
  const working = parts.map((p) => p.text).join('')
  const [draft, setDraft] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const nextVisit = { ...visit, note: draft ?? working }
  const warning = warningFor(nextVisit)
  const manual = parts.flatMap(({ issue, text }) =>
    issue && review[issue.id]?.action === 'edit'
      ? [{ id: issue.id, original: issue.noteQuote, proposed: text }]
      : [],
  )
  const [failed, setFailed] = useState<number[] | null>(null)
  const needsCheck = manual.length > 0 && failed?.length !== 0
  const [checkError, setCheckError] = useState(false)

  async function verify() {
    setBusy(true)
    setCheckError(false)
    try {
      setFailed(await checkManual(visit.transcript, manual))
    } catch {
      setCheckError(true)
    } finally {
      setBusy(false)
    }
  }

  function cancel() {
    if (busy) return
    if (draft === null) return close()
    if (draft !== working && !confirm('Discard edits to this copy?')) return
    setDraft(null)
    setError('')
  }

  async function save() {
    setBusy(true)
    setError('')
    try {
      replace(nextVisit, await liveReview(nextVisit))
    } catch {
      setError('Review failed. Your copy and previous review are still here. Try again.')
      setBusy(false)
    }
  }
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
      await navigator.clipboard.writeText(working)
      setCopied('Draft copied')
    } catch {
      setDiff(false)
      setCopied('Select and copy the text manually.')
    }
  }

  return (
    <dialog
      ref={dialog}
      className="preview"
      aria-label="Note preview"
      onCancel={(e) => {
        e.preventDefault()
        cancel()
      }}
    >
      {draft !== null ? (
        <>
          <header>
            <h2>Edit a copy</h2>
          </header>
          <div className="preview-scroll">
            <p>
              Saving sends this fictional note and the transcript to Gemini. A successful review replaces the
              current findings and decisions.
            </p>
            {urgent && <p className="alert">Priority flag open. Check the source before saving.</p>}
            <textarea
              autoFocus
              className="whole-note"
              aria-label="Working note copy"
              value={draft}
              disabled={busy}
              onChange={(e) => {
                setDraft(e.target.value)
                setError('')
              }}
            />
            <small>
              {draft.length.toLocaleString()} / {noteLimit.toLocaleString()} characters
            </small>
            {(warning || error) && (
              <p role="alert" className="alert">
                {warning || error}
              </p>
            )}
          </div>
          <footer>
            <button disabled={busy} onClick={cancel}>
              Cancel
            </button>
            <button
              className="primary"
              onClick={save}
              disabled={busy || !draft.trim() || draft === working || !!warning}
            >
              {busy ? 'Reviewing…' : 'Save and rerun review'}
            </button>
          </footer>
        </>
      ) : (
        <>
          <header>
            <h2>Note preview</h2>
            {canRun && (
              <button className="edit-copy" disabled={busy} onClick={() => setDraft(working)}>
                Edit a copy
              </button>
            )}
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
            ) : needsCheck ? (
              <div className="manual-check" aria-live="polite">
                {!canRun ? (
                  <p>Copying manual edits requires live review. This replay stays offline.</p>
                ) : warning ? (
                  <p>{warning}</p>
                ) : failed?.length ? (
                  <>
                    <p>Gemini couldn’t verify this wording. Compare it with the transcript.</p>
                    {failed.map((id) => (
                      <button className="resume" key={id} onClick={() => close(id)}>
                        Review edit {id} <ArrowUpRight />
                      </button>
                    ))}
                  </>
                ) : (
                  <>
                    <p>
                      {checkError
                        ? 'Check unavailable. Your edits are saved here.'
                        : 'Gemini will compare your edits with the transcript.'}
                    </p>
                    <button className="secondary" disabled={busy} onClick={verify}>
                      {busy ? 'Checking…' : 'Check manual edits'}
                    </button>
                  </>
                )}
              </div>
            ) : copied ? (
              <p role="status">{copied}</p>
            ) : (
              <label>
                <input type="checkbox" checked={compared} onChange={(e) => setCompared(e.target.checked)} />I
                compared the full note with the transcript.
              </label>
            )}
            <button className="primary" disabled={!!open.length || needsCheck || !compared} onClick={copy}>
              {copied === 'Draft copied' ? <Check /> : <Copy />}Copy draft
            </button>
          </footer>
        </>
      )}
    </dialog>
  )
}
