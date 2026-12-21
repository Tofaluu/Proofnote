import { useState } from 'react'
import { flushSync } from 'react-dom'
import { Intake } from './Intake'
import { ReviewDesk } from './ui/ReviewDesk'
import { Preview } from './Preview'
import { ground } from './domain/review'
import type { Analysis, Issue, Review, Visit } from './domain/types'
import example from '../fixtures/visit.json'

type Session = { visit: Visit; issues: Issue[]; mode: 'live' | 'replay' }

function switchWorkspace(update: () => void) {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return update()
  }
  document.startViewTransition(() => flushSync(update))
}

export function App() {
  const [visit, setVisit] = useState(example)
  const [session, setSession] = useState<Session | null>(null)
  const [history, setHistory] = useState<{ id: number; review: Review }[]>([])
  const [preview, setPreview] = useState(false)
  const [focus, setFocus] = useState<number | null>(null)
  const last = history.at(-1)
  const review = last?.review ?? {}

  function start(analysis: Analysis, mode: Session['mode']) {
    const issues = ground(visit, analysis)
    switchWorkspace(() => {
      setSession({ visit, issues, mode })
      window.scrollTo(0, 0)
    })
  }
  function exit(hasDrafts: boolean) {
    if (
      (hasDrafts || history.length) &&
      !confirm('Discard this review? The original text will stay in the editor.')
    )
      return
    switchWorkspace(() => {
      setSession(null)
      setFocus(null)
      setHistory([])
    })
  }

  if (!session) return <Intake visit={visit} setVisit={setVisit} start={start} />
  return (
    <>
      <ReviewDesk
        {...session}
        review={review}
        focusId={focus}
        onDecide={(id, decision) => setHistory([...history, { id, review: { ...review, [id]: decision } }])}
        undoId={last?.id}
        onUndo={() => setHistory(history.slice(0, -1))}
        onExit={exit}
        onPreview={() => {
          setFocus(null)
          setPreview(true)
        }}
      />
      {preview && (
        <Preview
          {...session}
          review={review}
          close={(id) => {
            setFocus(id ?? null)
            setPreview(false)
          }}
        />
      )}
    </>
  )
}
