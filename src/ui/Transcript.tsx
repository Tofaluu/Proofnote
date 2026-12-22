import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowUpRight, X } from 'lucide-react'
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
        // Escape belongs to the top dialog, even inside the mobile review sheet.
        e.stopPropagation()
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
        {span === null && <p>No unique passage is linked.</p>}
        {span ? (
          <>
            {transcript.slice(0, span.start)}
            <mark>{transcript.slice(span.start, span.end)}</mark>
            {transcript.slice(span.end)}
          </>
        ) : (
          transcript
        )}
      </div>
    </Popup>
  )
}

function location(text: string, start: number) {
  return 'Line ' + text.slice(0, start).split('\n').length
}

type TranscriptProps = {
  transcript: string
  checks: Evidence[]
  held: boolean
  inspect?: boolean
}

export function Transcript({ transcript, checks, held, inspect }: TranscriptProps) {
  const [source, setSource] = useState<Span | null | undefined>()
  return (
    <>
      <div className="rd-line rd-heading">
        <h2>Transcript</h2>
        <button onClick={() => setSource(checks[0]?.span ?? null)}>
          Full conversation <ArrowUpRight />
        </button>
      </div>
      <div className="rd-evidence">
        {checks.map(({ span, label, explanation }, index) => (
          <div key={index} className="rd-passage">
            {span ? (
              <button
                className="rd-source"
                onClick={() => setSource(span)}
                aria-label={'Open ' + label + ' in context, ' + location(transcript, span.start)}
              >
                <span className="rd-line">
                  <b>{label}</b>
                  <span>{location(transcript, span.start)}</span>
                  <ArrowUpRight />
                </span>
                <mark>{transcript.slice(span.start, span.end)}</mark>
              </button>
            ) : (
              <p className="rd-missing">
                {label} · No unique transcript match. Check the conversation manually.
              </p>
            )}
            {!held && !span && <p className="rd-reason">{explanation}</p>}
          </div>
        ))}
      </div>
      {!inspect && !held && checks.some((check) => check.span) && (
        <details className="rd-why">
          <summary>Why flagged?</summary>
          {[...new Set(checks.flatMap((c) => (c.span ? c.explanation.split('\n') : [])))].map((reason) => (
            <p key={reason}>{reason}</p>
          ))}
        </details>
      )}
      {source !== undefined && (
        <Conversation transcript={transcript} span={source} close={() => setSource(undefined)} />
      )}
    </>
  )
}
