import { useLayoutEffect, useRef } from 'react'
import { FileText } from 'lucide-react'
import { pending, segments } from '../domain/review'
import type { Issue, Review } from '../domain/types'
import { status } from './Finding'

type Props = {
  note: string
  issues: Issue[]
  review: Review
  original: boolean
  active?: Issue
  jump: number
  select: (issue: Issue) => void
}

function sectionText(text: string) {
  // Preserve the underlying line breaks, including whitespace around inserted spans.
  return text
    .split(/((?:^|\n)[ \t]*(?:[^\n:]{1,52}:(?=\s|$)|[\p{L}][\p{L} &/-]{1,42}(?=\n)))/gu)
    .map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part))
}

export function Note({ note, issues, review, original, active, select, jump }: Props) {
  const paper = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const page = paper.current!
    const claim = page.querySelector('[aria-current="true"]')
    if (!claim) return
    const area = page.getBoundingClientRect()
    const mark = claim.getBoundingClientRect()
    if (mark.top < area.top + 16 || mark.bottom > area.bottom - 20) {
      page.scrollTop +=
        mark.top - area.top - Math.min(area.height / 3, Math.max(20, area.height - mark.height - 32))
    }
  }, [active, original, review, jump])

  return (
    <article className="rd-paper rd-scroll" ref={paper} tabIndex={0} aria-label="Visit note">
      <div className="rd-line rd-mast">
        <h1>Visit note</h1>
        <span>
          <FileText />
          {original ? 'Original draft' : 'Working draft'}
        </span>
      </div>
      <div className="rd-copy">
        {segments(note, issues, original ? {} : review).map(({ issue, text }, i) => {
          if (!issue) return sectionText(text)
          const decision = review[issue.id]
          // Keep the marker with the final word without adding characters to the note.
          const tail = text.match(/\S{1,12}$/u)?.[0] ?? ''
          return (
            <span
              key={i}
              className="rd-claim"
              role="button"
              tabIndex={0}
              aria-label={
                text + ', finding ' + issue.id + ', ' + issue.title + ', ' + status(issue, decision)
              }
              aria-current={active === issue}
              data-revised={!original && (decision?.action === 'apply' || decision?.action === 'edit')}
              data-open={pending(issue, decision)}
              onClick={() => select(issue)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  select(issue)
                }
              }}
            >
              {text.slice(0, text.length - tail.length)}
              <span className="rd-end">
                {tail}
                <sup>
                  {!text && '+'}
                  {issue.id}
                </sup>
              </span>
            </span>
          )
        })}
      </div>
    </article>
  )
}

// Draw only between visible endpoints. Recompute when an excerpt, font or scroll position changes.
export function Connector() {
  const ref = useRef<SVGSVGElement>(null)
  useLayoutEffect(() => {
    const svg = ref.current!
    const host = svg.parentElement!
    const page = host.querySelector('.rd-paper')!
    const detail = host.querySelector('.rd-detail')!
    const marker = page.querySelector('[aria-current="true"] sup')
    const path = svg.querySelector('path')!
    function position() {
      const source = detail.querySelector('.rd-evidence:has(.rd-source)')
      if (!marker || !source || !svg.clientWidth) return path.removeAttribute('d')
      const frame = svg.getBoundingClientRect()
      const a = marker.getBoundingClientRect()
      const b = source.getBoundingClientRect()
      const left = page.getBoundingClientRect()
      const right = detail.getBoundingClientRect()
      const y = a.bottom + 12
      const end = b.top + b.height / 2
      if (y < left.top + 16 || y >= left.bottom || end <= right.top || end >= right.bottom)
        return path.removeAttribute('d')
      const bend = left.right - frame.left - 14
      const startX = a.left - frame.left + a.width / 2
      const startY = y - frame.top
      const endX = b.left - frame.left
      const endY = end - frame.top
      const handle = (endX - bend) * 0.6
      path.setAttribute(
        'd',
        `M${startX} ${startY - 12} v7 q0 5 5 5 H${bend} C${bend + handle} ${startY} ${endX - handle} ${endY} ${endX} ${endY}`,
      )
    }
    const observer = new ResizeObserver(position)
    observer.observe(page)
    observer.observe(detail)
    observer.observe(page.querySelector('.rd-copy')!)
    const changes = new MutationObserver(position)
    changes.observe(detail, { subtree: true, childList: true, attributes: true })
    host.addEventListener('scroll', position, true)
    position()
    return () => {
      host.removeEventListener('scroll', position, true)
      observer.disconnect()
      changes.disconnect()
    }
  })
  return (
    <svg className="rd-connector" aria-hidden ref={ref}>
      <path pathLength="1" />
    </svg>
  )
}
