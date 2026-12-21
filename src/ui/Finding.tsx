import { useState } from 'react'
import { Check, Pencil, Minus, Plus, TriangleAlert } from 'lucide-react'
import type { Decision, Issue, Visit } from '../domain/types'
import { Transcript } from './Transcript'

const kinds = {
  conflict: 'Conflict',
  unsupported: 'Unsupported',
  uncertain: 'Uncertain',
  omission: 'Omission',
}

export function status(issue: Issue, decision?: Decision) {
  if (!decision) return 'Open'
  if (decision.action === 'keep') return issue.urgent ? 'Flagged' : 'Kept'
  return { apply: 'Applied', defer: 'Deferred', edit: 'Edited' }[decision.action]
}

export function pending(decision?: Decision) {
  return !decision || decision.action === 'defer'
}

// Emphasize the changed words without shortening or normalizing either passage.
function changes(value: string, other: string) {
  const a = value.split(/(\s+)/)
  const b = other.split(/(\s+)/)
  let start = 0
  let tail = 0
  const limit = Math.min(a.length, b.length)
  while (start < limit && a[start] === b[start]) start++
  while (tail < limit - start && a.at(-tail - 1) === b.at(-tail - 1)) tail++
  if (!start && !tail) return value
  const end = a.length - tail
  return (
    <>
      {a.slice(0, start)}
      <strong>{a.slice(start, end)}</strong>
      {a.slice(end)}
    </>
  )
}

type Props = {
  issue: Issue
  visit: Visit
  decision?: Decision
  draft?: string
  setDraft: (value?: string) => void
  decide: (action: Decision['action'], text?: string) => void
}

export function Finding({ issue, visit, decision, decide, draft, setDraft }: Props) {
  const { checks, span, suggestion, urgent, blocked, kind } = issue
  const [current, setCurrent] = useState(0)
  const editing = draft !== undefined
  const [checked, setChecked] = useState(() => checks.map(() => false))
  const [acknowledged, setAcknowledged] = useState(false)
  const proposed = decision?.action === 'edit' ? decision.text : suggestion
  const original = span ? visit.note.slice(span.start, span.end) : ''
  const manual = !!blocked
  const multiple = checks.length > 1
  const needsReview = multiple || editing
  const locked = needsReview && !checked.every(Boolean)
  const unchanged = !draft?.trim() || draft.trim() === original.trim() || draft.trim() === decision?.text

  function resetChecks() {
    setChecked(checks.map(() => false))
    setCurrent(0)
  }

  function reviewCheck() {
    const updated = checked.map((done, i) => (i === current ? !done : done))
    setChecked(updated)
    if (updated[current] && updated.includes(false)) setCurrent(updated.indexOf(false))
  }

  return (
    <>
      {urgent && (
        <p className="rd-alert">
          <TriangleAlert /> Urgent · Immediate manual review required
        </p>
      )}
      <div className="rd-mobile rd-excerpt">
        {original ? (
          <>
            Original note<p>{original}</p>
          </>
        ) : span ? (
          <>
            Insertion after<p>{issue.afterQuote || 'End of note'}</p>
          </>
        ) : (
          'No unique note location'
        )}
      </div>
      <Transcript
        transcript={visit.transcript}
        checks={checks}
        current={current}
        select={setCurrent}
        checked={checked}
        confirm={multiple ? reviewCheck : undefined}
      />
      <div className="rd-line rd-title" data-open={pending(decision)} aria-live="polite">
        <span className="rd-num">{issue.id}</span>
        <h2>{issue.title}</h2>
        <span>
          {kinds[kind]} · {status(issue, decision)}
        </span>
      </div>
      {manual && (
        <p className="rd-missing">{blocked || 'Review manually. No automatic edit is available.'}</p>
      )}
      {!span && (issue.noteQuote || issue.afterQuote) && (
        <p className="rd-unlinked">
          Unverified note excerpt
          <br />
          {issue.noteQuote || issue.afterQuote}
        </p>
      )}
      {span && !original && (
        <p className="rd-reason">
          {issue.afterQuote ? <>Insert after “{issue.afterQuote}”</> : 'Insert at end of note'}
        </p>
      )}
      <div className="rd-diff">
        {original && (
          <div>
            {manual && !proposed ? (
              <span>{original}</span>
            ) : (
              <>
                <Minus aria-label="Replace" />
                <del>{changes(original, proposed)}</del>
              </>
            )}
          </div>
        )}
        {!editing && proposed && (
          <div className="rd-add">
            <Plus aria-label="Proposed" />
            <ins>{changes(proposed, original)}</ins>
          </div>
        )}
      </div>
      {decision?.action === 'edit' && !editing && <p className="rd-reason">Showing your wording.</p>}
      {editing ? (
        <>
          <label className="rd-draft">
            Your wording
            <textarea
              autoFocus
              autoComplete="off"
              spellCheck={false}
              value={draft}
              rows={3}
              placeholder={manual ? 'Describe only what you can verify…' : ''}
              onChange={(e) => {
                setDraft(e.target.value)
                if (checked.some(Boolean)) resetChecks()
              }}
            />
          </label>
          {!multiple && (
            <label className="rd-consent">
              <input type="checkbox" disabled={!draft.trim()} checked={checked[0]} onChange={reviewCheck} />I
              checked my wording against the conversation.
            </label>
          )}
          <p className="rd-hint">No AI recheck. {multiple && 'Confirm each source above after editing.'}</p>
          <div className="rd-actions">
            <button
              className="rd-primary"
              disabled={locked || unchanged}
              onClick={() => decide('edit', draft.trim())}
            >
              Save edit
            </button>
            <button
              className="rd-btn"
              onClick={() => {
                setDraft()
                resetChecks()
              }}
            >
              Cancel
            </button>
          </div>
        </>
      ) : (
        <>
          {manual && decision?.action !== 'keep' && (
            <label className="rd-consent">
              <input
                type="checkbox"
                checked={acknowledged}
                onChange={(e) => setAcknowledged(e.target.checked)}
              />
              {urgent
                ? 'I will escalate this for immediate review. No alert is sent.'
                : 'I independently verified the original wording.'}
            </label>
          )}
          <div className="rd-actions">
            {!manual && decision?.action !== 'edit' && suggestion && (
              <button
                className="rd-primary"
                disabled={locked || decision?.action === 'apply'}
                onClick={() => decide('apply')}
              >
                <Check />
                {multiple ? 'Apply full edit' : 'Apply edit'}
              </button>
            )}
            <button
              className={manual && !issue.canRewrite ? 'rd-primary' : 'rd-btn'}
              disabled={locked || (manual && !acknowledged) || decision?.action === 'keep'}
              onClick={() => decide('keep')}
            >
              {urgent ? 'Flag for immediate review' : 'Keep original'}
            </button>
            {issue.canRewrite && (
              <button
                className={manual ? 'rd-primary' : 'rd-btn'}
                onClick={() => {
                  resetChecks()
                  setDraft(proposed)
                }}
              >
                <Pencil />
                {manual ? 'Write correction' : 'Edit'}
              </button>
            )}
            <button
              className="rd-btn"
              disabled={decision?.action === 'defer'}
              onClick={() => decide('defer')}
            >
              Defer
            </button>
          </div>
          <p className="rd-hint">
            {locked && 'One edit covers several checks. Review each first. '}Deferring keeps this open and
            blocks copying.
          </p>
        </>
      )}
    </>
  )
}
