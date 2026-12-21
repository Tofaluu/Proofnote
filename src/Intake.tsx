import { useEffect, useState } from 'react'
import { ArrowRight, AudioLines, FileText, LoaderCircle, Play, RotateCcw } from 'lucide-react'
import { Brand } from './Brand'
import { looksIdentifiable, noteLimit, transcriptLimit } from './domain/input'
import type { Analysis, Visit } from './domain/types'
import example from '../fixtures/visit.json'
import replay from '../fixtures/replay.json'

type Props = {
  visit: Visit
  setVisit: (v: Visit) => void
  start: (a: Analysis, mode: 'live' | 'replay') => void
}

export function Intake({ visit, setVisit, start }: Props) {
  const [available, setAvailable] = useState<boolean>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const sample = visit.note === example.note && visit.transcript === example.transcript
  const complete = visit.note.trim() && visit.transcript.trim()
  const tooLong = visit.note.length > noteLimit || visit.transcript.length > transcriptLimit
  const warning = tooLong
    ? 'Shorten the text to fit the limits shown.'
    : looksIdentifiable(visit.note + '\n' + visit.transcript)
      ? 'Possible personal details detected. Use fictional text only.'
      : ''

  useEffect(() => {
    fetch('/api/review')
      .then((r) => r.json())
      .then((r) => setAvailable(!!r.available))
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
      const response = await fetch('/api/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(visit),
      })
      const result = await response.json()
      if (response.ok) return start(result, 'live')
      setError(result.error)
    } catch {
      setError('The review could not finish. Your text is still here. Please try again.')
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
          <span>Fictional visits only</span>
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
            {warning || error ? (
              <p className="alert">{warning || error}</p>
            ) : busy ? (
              <p>Comparing both documents. This can take up to a minute.</p>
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
                onClick={() => start(replay as Analysis, 'replay')}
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
