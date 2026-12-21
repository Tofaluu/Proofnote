import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowRight, ArrowUpRight, Check, X } from 'lucide-react'
import type { Evidence, Span } from '../domain/types'

export function Popup({
  title,
  close,
  children,
  sheet = false,
}: {
  title: string
  close: () => void
  children: ReactNode
  sheet?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    if (!sheet) dialog.querySelector('mark, [aria-current="true"]')?.scrollIntoView({ block: 'center' })
    return () => dialog.close()
  }, [sheet])
  return (
    <dialog
      ref={ref}
      className={sheet ? 'rd-sheet' : 'rd-popup'}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      {!sheet && (
        <div className="rd-line rd-pophead">
          <h2>{title}</h2>
          <button aria-label={'Close ' + title.toLowerCase()} onClick={close}>
            <X />
          </button>
        </div>
      )}
      {children}
    </dialog>
  )
}

function highlight(text: string, span?: Span | null, offset = 0) {
  if (!span) return text
  const start = Math.max(0, span.start - offset)
  const end = Math.min(text.length, span.end - offset)
  if (end <= start) return text
  return (
    <>
      {text.slice(0, start)}
      <mark>{text.slice(start, end)}</mark>
      {text.slice(end)}
    </>
  )
}

export function Conversation({
  transcript,
  span,
  close,
}: {
  transcript: string
  span?: Span | null
  close: () => void
}) {
  return (
    <Popup title="Full conversation" close={close}>
      <div className="rd-scroll rd-full" tabIndex={0}>
        {!span && <p>No unique passage is linked.</p>}
        {highlight(transcript, span)}
      </div>
    </Popup>
  )
}

function location(text: string, start: number) {
  return 'Line ' + text.slice(0, start).split('\n').length
}

// Keep the entire source span, even when it crosses turns. Context stays in document order.
function Passage({ text, span }: { text: string; span: Span }) {
  const [expanded, setExpanded] = useState(false)
  const from = text.slice(0, span.start).lastIndexOf('\n') + 1
  const next = text.indexOf('\n', span.end)
  const to = next < 0 ? text.length : next
  const before = text.slice(0, from).trimEnd().split('\n').at(-1) || ''
  const after = text.slice(to).trimStart().split('\n')[0]
  const left = Math.max(from, span.start - 300)
  const right = Math.min(to, span.end + 300)
  return (
    <div className="rd-passage" data-expanded={expanded}>
      {before && (
        <p className="rd-neighbor">
          {before.length > 260 && '…'}
          {before.slice(-260)}
        </p>
      )}
      <div className="rd-source">
        <b>{location(text, span.start)}</b>
        <div>
          {left > from && '…'}
          {highlight(text.slice(left, right), span, left)}
          {right < to && '…'}
        </div>
      </div>
      {after && (
        <p className="rd-neighbor">
          {after.slice(0, 260)}
          {after.length > 260 && '…'}
        </p>
      )}
      {(before || after) && (
        <button className="rd-context" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? 'Hide' : 'Show'} surrounding lines
        </button>
      )}
    </div>
  )
}

type TranscriptProps = {
  transcript: string
  checks: Evidence[]
  current: number
  select: (index: number) => void
  checked: boolean[]
  confirm?: () => void
}

export function Transcript({ transcript, checks, current, select, checked, confirm }: TranscriptProps) {
  const [full, setFull] = useState(false)
  const active = checks[current]
  const reviewed = checked.filter(Boolean).length
  return (
    <>
      <div className="rd-line rd-heading">
        <h2>Transcript</h2>
        <button onClick={() => setFull(true)}>
          Full conversation <ArrowUpRight />
        </button>
      </div>
      {checks.length > 1 && (
        <div className="rd-checks">
          {checks.map(({ label, span }, i) => (
            <button key={i} className="rd-btn" aria-pressed={i === current} onClick={() => select(i)}>
              {label || 'Check ' + (i + 1)}
              {checked[i] && <Check aria-label="Reviewed" />}
              <span>{span ? location(transcript, span.start) : 'Unlinked'}</span>
            </button>
          ))}
        </div>
      )}
      {active?.span ? (
        <Passage key={current} text={transcript} span={active.span} />
      ) : (
        <p className="rd-missing">No unique transcript match. Review the full conversation manually.</p>
      )}
      <p className="rd-reason">{active?.explanation}</p>
      {confirm && active && (
        <label className="rd-consent rd-confirm">
          <input
            type="checkbox"
            aria-label={'I checked ' + active.label}
            checked={checked[current]}
            onChange={confirm}
          />
          <span>I checked this source</span>
          <small>
            {reviewed} of {checks.length} checked
          </small>
          {!checked[current] && reviewed < checks.length - 1 && <ArrowRight aria-hidden />}
        </label>
      )}
      {full && <Conversation transcript={transcript} span={active?.span} close={() => setFull(false)} />}
    </>
  )
}
