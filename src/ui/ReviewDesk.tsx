import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ChevronLeft, ChevronRight, List, Undo2, X } from 'lucide-react'
import { linkSources, type SourceLink } from '../domain/sources'
import { Brand } from '../Brand'
import { pending, unresolved } from '../domain/review'
import type { Decision, Issue, Review, Visit } from '../domain/types'
import { Finding, status } from './Finding'
import { Connector, Note } from './Note'
import { Conversation, Popup } from './Transcript'
import { ClaimEvidence } from './ClaimEvidence'
import './review.css'

type Props = {
  visit: Visit
  issues: Issue[]
  links?: SourceLink[]
  review: Review
  onDecide: (id: number, decision: Decision) => void
  onUndo: () => void
  undoId?: number
  onPreview: () => void
  onExit: (hasDrafts: boolean) => void
  mode: 'live' | 'replay'
  focusId: number | null
}

export function ReviewDesk({
  visit,
  issues,
  links,
  review,
  onDecide,
  onUndo,
  undoId,
  onPreview,
  onExit,
  mode,
  focusId,
}: Props) {
  const [mobile, setMobile] = useState(() => matchMedia('(max-width: 800px)').matches)
  const [sheet, setSheet] = useState(false)
  const [popup, setPopup] = useState<'guide' | 'list' | 'transcript' | null>(null)
  const [original, setOriginal] = useState(false)
  const sources = useMemo(() => links ?? linkSources(visit, []), [links, visit])
  const [inspected, inspect] = useState<SourceLink>()
  const [id, setId] = useState(() => (issues.find((issue) => issue.urgent) ?? issues[0])?.id)
  const [notice, setNotice] = useState('')
  const [drafts, setDrafts] = useState<Record<number, string | undefined>>({})
  const unfinished = issues.find((item) => drafts[item.id] !== undefined)
  const [jump, setJump] = useState(0)
  const canUndo = undoId !== undefined
  const detail = useRef<HTMLElement>(null)
  const index = issues.findIndex((issue) => issue.id === id)
  const active = issues[index]
  const decision = review[id]
  const open = unresolved(issues, review)
  const priority = open.filter((issue) => issue.urgent)
  const total = issues.length

  useLayoutEffect(() => {
    const query = matchMedia('(max-width: 800px)')
    function resize() {
      setMobile(query.matches)
      setSheet(false)
    }
    query.addEventListener('change', resize)
    return () => query.removeEventListener('change', resize)
  }, [])

  useLayoutEffect(() => {
    if (focusId !== null) {
      inspect(undefined)
      setId(focusId)
      setJump((n) => n + 1)
      setSheet(true)
      setOriginal(false)
    }
  }, [focusId])

  useLayoutEffect(() => {
    detail.current?.scrollTo(0, 0)
    detail.current?.querySelectorAll('.rd-scroll').forEach((el) => el.scrollTo(0, 0))
  }, [id, decision, focusId, inspected])

  function select(issue: Issue) {
    inspect(undefined)
    setNotice('')
    setId(issue.id)
    setJump((n) => n + 1)
    setSheet(true)
    setPopup(null)
    if (detail.current) detail.current.scrollTop = 0
  }

  function setDraft(value?: string) {
    setDrafts((previous) => ({ ...previous, [id]: value }))
  }

  function preview() {
    if (!unfinished) return onPreview()
    select(unfinished)
    setNotice('Save or cancel your edit first')
  }

  function decide(action: Decision['action'], text = '') {
    if (document.activeElement?.matches(':focus-visible')) detail.current?.focus({ preventScroll: true })
    setNotice('')
    setDraft()
    onDecide(id, { action, text })
    setOriginal(false)
    const rest = [...issues.slice(index + 1), ...issues.slice(0, index)]
    const next =
      rest.find((item) => item.urgent && !review[item.id]) ??
      rest.find((item) => !review[item.id]) ??
      rest.find((item) => pending(item, review[item.id]))
    if (next) select(next)
    else setSheet(false)
  }

  function undo() {
    if (undoId === undefined) return
    inspect(undefined)
    onUndo()
    setId(undoId)
    setOriginal(false)
    setNotice('Decision undone')
  }

  const previous = issues.find((item) => item.id === undoId)
  const lastDecision = previous && review[previous.id]
  const savedText =
    lastDecision?.action === 'edit'
      ? lastDecision.text
      : lastDecision?.action === 'apply'
        ? previous?.suggestion
        : ''
  const receipt =
    notice ||
    (previous && (
      <button className="rd-return" onClick={() => select(previous)} title={previous.title}>
        {status(previous, review[previous.id])} · Finding {previous.id}
        {mobile && savedText && <span>{savedText}</span>}
      </button>
    ))

  const arrows = total > 1 && (
    <>
      <button aria-label="Previous finding" onClick={() => select(issues[(index + total - 1) % total])}>
        <ChevronLeft />
      </button>
      <button aria-label="Next finding" onClick={() => select(issues[(index + 1) % total])}>
        <ChevronRight />
      </button>
    </>
  )

  const panel = (
    <aside ref={detail} tabIndex={-1} className="rd-detail rd-scroll" aria-label="Evidence review">
      {mobile && canUndo && (
        <div className="rd-line rd-receipt">
          <span role="status">{receipt}</span>
          <button onClick={undo}>
            <Undo2 />
            Undo
          </button>
        </div>
      )}
      {inspected ? (
        <div className="rd-inspect" key={inspected.start}>
          <div className="rd-line">
            <h2>Source check</h2>
            {active && (
              <button className="rd-btn" onClick={() => select(active)}>
                <ArrowLeft />
                Back to finding {active.id}
              </button>
            )}
          </div>
          <p className="rd-selected">{visit.note.slice(inspected.start, inspected.end)}</p>
          <ClaimEvidence link={inspected} transcript={visit.transcript} />
        </div>
      ) : active ? (
        <Finding
          key={id + '-' + decision?.action + '-' + decision?.text}
          issue={active}
          links={sources}
          visit={visit}
          draft={drafts[id]}
          setDraft={setDraft}
          decision={decision}
          decide={decide}
        />
      ) : (
        <>
          <h2>No findings returned</h2>
          <p>Compare the whole note with the transcript. The review may have missed errors.</p>
          <button className="rd-btn" onClick={() => setPopup('transcript')}>
            Full conversation
          </button>
        </>
      )}
    </aside>
  )

  return (
    <div className="rd">
      <span role="status" className="rd-sr-only">
        {inspected
          ? 'Source check. ' + inspected.sources.length + ' linked passages.'
          : active
            ? 'Finding ' + active.id + ' of ' + total + '. ' + active.title
            : 'No findings returned. Check the entire note.'}
      </span>
      <header className="app-header">
        <div className="app-frame">
          <Brand />
          <span className="rd-mode">
            {mode === 'replay' ? 'Recorded review' : 'Live analysis'} · Fictional visit
          </span>
          <button onClick={() => setPopup('guide')}>Guide</button>
          <button className="rd-btn" onClick={preview}>
            {unfinished ? 'Finish edit' : 'Preview note'} <ChevronRight />
          </button>
        </div>
      </header>
      <main className="app-frame">
        <div className="rd-bar rd-line">
          <div className="rd-tabs">
            <button aria-pressed={!original} onClick={() => setOriginal(false)}>
              Working note
            </button>
            <button aria-pressed={original} onClick={() => setOriginal(true)}>
              Original
            </button>
          </div>
          <span role="status" key={notice || undoId} className="rd-notice">
            {receipt}
          </span>
          <button onClick={undo} disabled={!canUndo}>
            <Undo2 />
            Undo
          </button>
          {total > 0 && (
            <nav aria-label="Findings" className="rd-line">
              <button className="rd-btn" onClick={() => setPopup('list')}>
                <List />
                {open.length} open · {total} total
                {priority.length > 0 && <b>{priority.length} priority</b>}
              </button>
              <div className="rd-marks">
                {issues.map((issue) => (
                  <button
                    key={issue.id}
                    aria-label={'Finding ' + issue.id + ', ' + issue.title}
                    title={issue.title}
                    data-open={pending(issue, review[issue.id])}
                    aria-current={!inspected && issue === active}
                    onClick={() => select(issue)}
                  >
                    {issue.id}
                  </button>
                ))}
              </div>
              {arrows}
            </nav>
          )}
        </div>
        <div className="rd-body" data-inspecting={!!inspected}>
          <Note
            note={visit.note}
            issues={issues}
            review={review}
            original={original}
            active={inspected ? undefined : active}
            links={sources}
            inspected={inspected}
            inspect={(link) => {
              inspect(link)
              setSheet(true)
              setNotice('')
            }}
            jump={jump}
            select={select}
          />
          {!mobile && (
            <>
              {panel}
              {(active || inspected) && (
                <Connector
                  key={inspected ? 'source' + inspected.start : id}
                  id={inspected ? undefined : id}
                />
              )}
            </>
          )}
        </div>
        {mobile && (
          <button
            className="rd-primary"
            onClick={() => {
              if (!total) setPopup('transcript')
              else if (open.length) select(pending(active, decision) ? active : open[0])
              else preview()
            }}
          >
            {!total
              ? 'No findings · Full conversation'
              : open.length
                ? 'Review ' + open.length + (open.length === 1 ? ' finding' : ' findings')
                : 'Preview reviewed note'}{' '}
            <ChevronRight />
          </button>
        )}
        <footer className="rd-line">
          <span>{mode === 'replay' ? 'Replay' : 'Live'} · Select any sentence to check its source</span>
          <button onClick={() => onExit(!!unfinished)}>New visit</button>
        </footer>
      </main>
      {mobile && sheet && (active || inspected) && (
        <Popup title="Evidence review" sheet close={() => setSheet(false)}>
          <div className="rd-line rd-sheetbar">
            {!inspected && arrows}
            <span>{inspected ? 'Sentence evidence' : 'Finding ' + (index + 1) + ' of ' + total}</span>
            <button onClick={() => setSheet(false)}>
              Close <X />
            </button>
          </div>
          {panel}
        </Popup>
      )}
      {popup === 'list' && (
        <Popup title="All findings" close={() => setPopup(null)}>
          <div className="rd-scroll rd-list">
            {issues.map((issue) => (
              <button
                key={issue.id}
                data-open={pending(issue, review[issue.id])}
                aria-current={issue === active}
                onClick={() => select(issue)}
              >
                <span className="rd-num">{issue.id}</span>
                <span>
                  {issue.urgent && <b>Priority · </b>}
                  {issue.title}
                  {!issue.span && ' · Unlinked'}
                </span>
                <span>{status(issue, review[issue.id])}</span>
              </button>
            ))}
          </div>
        </Popup>
      )}
      {popup === 'guide' && (
        <Popup title="Review guide" close={() => setPopup(null)}>
          <div className="rd-scroll rd-guide">
            <p>
              Select any sentence to see its linked passages. Numbered passages open AI findings. The findings
              list includes passages that couldn’t be linked.
            </p>
            <p>
              Open a quote to read it in context. Compare all the evidence before confirming a shared edit.
              Verify your own wording after every change.
            </p>
            <p>If the evidence is unclear, preserve uncertainty or defer. Overlapping edits are blocked.</p>
            <p>
              Keep original leaves the draft unchanged. Defer leaves the finding open. You can undo decisions
              or revisit any finding.
            </p>
            <p>
              Review priority flags immediately. No alert is sent. Acknowledging alone keeps copying off.
              Where both records are linked, write and verify a correction. Otherwise review outside
              Proofnote.
            </p>
            <p>AI may miss errors. Review the whole draft before copying. Use fictional data only.</p>
          </div>
        </Popup>
      )}
      {popup === 'transcript' && <Conversation transcript={visit.transcript} close={() => setPopup(null)} />}
    </div>
  )
}
