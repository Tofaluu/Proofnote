import { useEffect, useState } from 'react'
import { ArrowRight, AudioLines, FileText, LoaderCircle, Play, RotateCcw } from 'lucide-react'
import { Brand } from './Brand'
import { noteLimit, transcriptLimit } from './domain/input'
import { liveReview, warningFor, unlock, reviewStatus } from './live'
import type { Analysis, Visit } from './domain/types'
import example from '../fixtures/visit.json'
import replay from '../fixtures/replay.json'
import links from '../fixtures/links.json'

type Props = {
  visit: Visit
  setVisit: (v: Visit) => void
  start: (a: Analysis, mode: 'live' | 'replay', canRun: boolean) => void
}

export function Intake({ visit, setVisit, start }: Props) {
  const [available, setAvailable] = useState<boolean>()
  const [claims, setClaims] = useState(false)
  const [locked, setLocked] = useState(false)
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const sample = visit.note === example.note && visit.transcript === example.transcript
  const complete = visit.note.trim() && visit.transcript.trim()
  const warning = warningFor(visit)

  useEffect(() => {
    reviewStatus()
      .then((r) => r.json())
      .then((r) => {
        setAvailable(!!r.available)
        setLocked(!!r.locked)
        setClaims(!!r.claims)
      })
      .catch(() => setAvailable(false))
  }, [])

  function change(next: Visit) {
    setVisit(next)
    setError('')
  }

  async function analyze() {
    setBusy(true)
    setError('')
    try {
      return start(await liveReview(visit), 'live', true)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Review failed. Please try again.')
    }
    setBusy(false)
  }

  function document(field: keyof Visit, title: string, limit: number) {
    return (
      <label className={'document ' + field}>
        <span>
          {field === 'note' ? <FileText /> : <AudioLines />}
          {title}
          <small>
            {visit[field].length.toLocaleString('en-US')} / {limit.toLocaleString('en-US')}
          </small>
        </span>
        <textarea
          autoComplete="off"
          value={visit[field]}
          placeholder={'Paste a fictional ' + title.toLowerCase() + '…'}
          aria-label={title}
          spellCheck={false}
          disabled={busy}
          onChange={(event) => change({ ...visit, [field]: event.target.value })}
        />
      </label>
    )
  }

  return (
    <div className="intake">
      <header className="app-header">
        <div className="app-frame">
          <Brand />
          <span>{claims ? 'Claim audit · Fictional only' : 'Fictional visits only'}</span>
        </div>
      </header>
      <main className="app-frame">
        <div className="intro">
          <div>
            <h1>
              Check the <span>draft.</span>
            </h1>
            <p>Compare the note with what was said. You decide what changes.</p>
          </div>
          <div className="tools">
            {!sample && (
              <button disabled={busy} onClick={() => change(example)}>
                <RotateCcw />
                Restore example
              </button>
            )}
            <button
              disabled={busy || (!visit.note && !visit.transcript)}
              onClick={() => change({ note: '', transcript: '' })}
            >
              Clear both
            </button>
          </div>
        </div>
        <div className="documents">
          {document('transcript', 'Visit transcript', transcriptLimit)}
          {document('note', 'Draft note', noteLimit)}
        </div>
        <div className="run">
          <div aria-live="polite">
            {locked ? (
              <form
                className="unlock"
                onSubmit={async (e) => {
                  e.preventDefault()
                  setBusy(true)
                  try {
                    await unlock(code.trim())
                    setAvailable(true)
                    setClaims(true)
                    setLocked(false)
                    setError('')
                    setCode('')
                  } catch {
                    setError('Could not unlock live review. Check your code and try again.')
                  } finally {
                    setBusy(false)
                  }
                }}
              >
                <input
                  aria-label="Live access code"
                  placeholder="Live access code"
                  type="password"
                  autoComplete="off"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                />
                <button className="secondary" disabled={busy || !code.trim()}>
                  Unlock live review
                </button>
                {error && <p className="alert">{error}</p>}
              </form>
            ) : warning || error ? (
              <p className="alert">{warning || error}</p>
            ) : busy ? (
              <p>
                {claims
                  ? 'Checking individual claims against the conversation…'
                  : 'Comparing both documents. This can take up to a minute.'}
              </p>
            ) : available === false ? (
              <p>
                Live review needs a server key.{' '}
                {sample
                  ? 'Try the recorded review without sending data.'
                  : 'Restore the example to try a recorded review.'}
              </p>
            ) : (
              <p>Live review sends both texts to Gemini. Never paste real patient data.</p>
            )}
          </div>
          <div className="run-actions">
            {sample && (
              <button
                className={available === false ? 'primary' : 'secondary'}
                disabled={busy}
                onClick={() => start({ ...replay, links } as Analysis, 'replay', !!available)}
              >
                <Play />
                Recorded example
              </button>
            )}
            {available !== false && (
              <button
                className="primary"
                disabled={!complete || !!warning || busy || !available}
                onClick={analyze}
              >
                {busy ? (
                  <>
                    <LoaderCircle className="spinner" />
                    Comparing…
                  </>
                ) : (
                  <>
                    Run live review <ArrowRight />
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}
