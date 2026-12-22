import { useState } from 'react'
import { Check, Pencil, Minus, Plus, TriangleAlert } from 'lucide-react'
import type { Decision, Issue, Visit } from '../domain/types'
import { Transcript } from './Transcript'
import { ClaimEvidence } from './ClaimEvidence'
import type { SourceLink } from '../domain/sources'
import { pending, wordingChanged } from '../domain/review'

const kinds = {
  conflict: 'Conflict',
  unsupported: 'Unsupported',
  uncertain: 'Uncertain',
  omission: 'Omission',
}

export function status(issue: Issue, decision?: Decision) {
  if (!decision) return 'Open'
  if (decision.action === 'keep') return issue.urgent ? 'Acknowledged' : 'Kept'
  return { apply: 'Applied', defer: 'Deferred', edit: 'Edited' }[decision.action]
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

function ClaimDetails({ link, transcript }: { link: SourceLink; transcript: string }) {
  const [open, setOpen] = useState(false)
  return (
    <details className="rd-claim-details" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        {link.claims.some((c) => c.gap)
          ? 'Evidence gap · Check claims'
          : 'Check claims in the original sentence'}
      </summary>
      {open && (
        <div className="rd-inspect">
          <ClaimEvidence link={link} transcript={transcript} />
        </div>
      )}
    </details>
  )
}

type Props = {
  links: SourceLink[]
  issue: Issue
  visit: Visit
  decision?: Decision
  draft?: string
  setDraft: (value?: string) => void
  decide: (action: Decision['action'], text?: string) => void
}

export function Finding({ issue, links, visit, decision, decide, draft, setDraft }: Props) {
  const { checks, span, suggestion, urgent, blocked, kind } = issue
  const editing = draft !== undefined
  const [checked, setChecked] = useState(false)
  const [acknowledged, setAcknowledged] = useState(false)
  const [revising, setRevising] = useState(false)
  const resolved = !editing && !pending(issue, decision) && !revising
  const proposed =
    decision?.action === 'edit' ? decision.text : resolved && decision?.action === 'keep' ? '' : suggestion
  const original = span ? visit.note.slice(span.start, span.end) : ''
  const manual = !!blocked
  const multiple = checks.length > 1
  const needsReview = multiple || editing
  const locked = needsReview && !checked
  const unchanged = !draft || !wordingChanged(original, draft) || draft.trim() === decision?.text

  return (
    <>
      {urgent && (
        <p className="rd-alert">
          <TriangleAlert /> AI priority flag · {resolved ? 'Manually corrected' : 'Review now'} · No alert
          sent
        </p>
      )}
      <div className="rd-context rd-scroll" tabIndex={0} aria-label="Source passages" role="region">
        <Transcript transcript={visit.transcript} checks={checks} held={!!issue.hold} />
        {span &&
          span.end > span.start &&
          links
            .filter((l) => l.start < span.end && l.end > span.start && l.claims.length)
            .map((l) => <ClaimDetails key={l.start} link={l} transcript={visit.transcript} />)}
      </div>
      <div className="rd-resolution rd-scroll">
        <div className="rd-line rd-title" data-open={pending(issue, decision)} aria-live="polite">
          <span className="rd-num">{issue.id}</span>
          <h2>{issue.title}</h2>
          <span>
            {kinds[kind]} · {status(issue, decision)}
          </span>
        </div>
        {blocked && !resolved && (
          <p className="rd-missing">
            {urgent && !issue.canRewrite ? 'Copying is off. Review the original separately.' : blocked}
          </p>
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
              {!proposed || editing ? (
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
              <Plus aria-label={resolved ? 'Saved' : 'Proposed'} />
              <ins>{changes(proposed, original)}</ins>
            </div>
          )}
        </div>
        {decision?.action === 'edit' && !editing && <p className="rd-reason">Showing your wording.</p>}
        {resolved ? (
          <div className="rd-actions">
            <button className="rd-btn" onClick={() => setRevising(true)}>
              Change decision
            </button>
          </div>
        ) : editing ? (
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
                  setChecked(false)
                }}
              />
            </label>
            <div className="rd-decision">
              <label className="rd-consent">
                <input
                  type="checkbox"
                  disabled={!draft.trim()}
                  checked={checked}
                  onChange={(e) => setChecked(e.target.checked)}
                />
                {urgent
                  ? 'I reviewed this priority flag and verified my correction against the conversation.'
                  : 'I checked my wording against the conversation.'}
              </label>
              <p className="rd-hint">Manual edits need a live check before copying.</p>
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
                    setChecked(false)
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="rd-decision">
            {multiple && (!manual || urgent) && (
              <label className="rd-consent rd-confirm">
                <input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />I
                compared each passage with the note.
              </label>
            )}
            {manual && !urgent && decision?.action !== 'keep' && (
              <label className="rd-consent">
                <input
                  type="checkbox"
                  checked={acknowledged}
                  onChange={(e) => setAcknowledged(e.target.checked)}
                />
                I independently verified the original wording.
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
                disabled={(manual && !urgent ? !acknowledged : locked) || decision?.action === 'keep'}
                onClick={() => decide('keep')}
              >
                {urgent ? 'Acknowledge flag' : 'Keep original'}
              </button>
              {issue.canRewrite && (
                <button
                  className={manual ? 'rd-primary' : 'rd-btn'}
                  onClick={() => {
                    setChecked(false)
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
            {decision?.action === 'defer' ? (
              <p className="rd-hint">Deferred. Resolve this finding before copying.</p>
            ) : null}
          </div>
        )}
      </div>
    </>
  )
}
