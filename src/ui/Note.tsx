import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowUp, FileText } from 'lucide-react'
import { pending, segments } from '../domain/review'
import type { Issue, Review } from '../domain/types'
import { status } from './Finding'
import type { SourceLink } from '../domain/sources'

type Props = {
  note: string
  issues: Issue[]
  review: Review
  original: boolean
  active?: Issue
  jump: number
  select: (issue: Issue) => void
  links: SourceLink[]
  inspected?: SourceLink
  inspect: (link: SourceLink) => void
}

function sectionText(text: string) {
  // Preserve the underlying line breaks, including whitespace around inserted spans.
  return text
    .split(/((?:^|\n)[ \t]*(?:[^\n:]{1,52}:(?=\s|$)|[\p{L}][\p{L} &/-]{1,42}(?=\n)))/gu)
    .map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part))
}

// A flag may cover just one clause. Leave the rest of its sentence inspectable.
function linkedText(text: string, start: number, { links, inspected, inspect }: Props) {
  const pieces = []
  let cursor = 0
  for (const link of links) {
    if (link.end <= start) continue
    if (link.start >= start + text.length) break
    const from = Math.max(0, link.start - start)
    const to = Math.min(text.length, link.end - start)
    const part = text.slice(from, to)
    if (!part.trim()) continue
    pieces.push(text.slice(cursor, from))
    pieces.push(
      <span
        key={link.start}
        className="rd-sentence"
        role="button"
        tabIndex={0}
        aria-current={inspected === link}
        onClick={() => inspect(link)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            inspect(link)
          }
        }}
      >
        {text[from - 1] !== undefined && text[from - 1] !== '\n' ? part : noteHeading(part)}
      </span>,
    )
    cursor = to
  }
  pieces.push(text.slice(cursor))
  return pieces
}

function noteHeading(part: string) {
  return /^[\p{L}][\p{L} &/-]{1,42}$/u.test(part) ? <strong>{part}</strong> : sectionText(part)
}

export function Note(props: Props) {
  const { note, issues, review, original, active, select, jump, inspected } = props
  const paper = useRef<HTMLElement>(null)
  const previous = useRef<SourceLink | undefined>(undefined)
  useLayoutEffect(() => {
    // Keep a clicked sentence under the pointer. Explicit jumps still scroll.
    const picked = inspected && previous.current !== inspected
    previous.current = inspected
    if (picked) return
    const page = paper.current!
    const claim = page.querySelector('[aria-current="true"]')
    if (!claim) return
    const area = page.getBoundingClientRect()
    const mark = claim.getBoundingClientRect()
    if (mark.top < area.top + 16 || mark.bottom > area.bottom - 20) {
      page.scrollTop +=
        mark.top - area.top - Math.min(area.height / 3, Math.max(20, area.height - mark.height - 32))
    }
  }, [active, original, review, jump, inspected])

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
        {segments(note, issues, original ? {} : review).map(({ issue, text, start }, i) => {
          if (!issue) return linkedText(text, start, props)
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

// When the marker leaves the paper, route its line to a return button at that edge.
export function Connector({ id }: { id?: number }) {
  const ref = useRef<SVGSVGElement>(null)
  const pin = useRef<HTMLButtonElement>(null)
  const [edge, setEdge] = useState<'above' | 'below' | null>(null)

  function returnToMarker() {
    const claim = ref.current?.parentElement?.querySelector<HTMLElement>('.rd-copy [aria-current="true"]')
    claim?.focus({ preventScroll: true })
    const target = claim?.querySelector('sup') ?? claim
    target?.scrollIntoView({
      block: 'center',
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
  }

  useLayoutEffect(() => {
    const svg = ref.current!
    const host = svg.parentElement!
    const page = host.querySelector('.rd-paper')!
    const detail = host.querySelector('.rd-detail')!
    const marker = page.querySelector('[aria-current="true"] sup, .rd-sentence[aria-current="true"]')
    const path = svg.querySelector('path')!
    function position() {
      const source = detail.querySelector('.rd-evidence:has(.rd-source)')
      if (!marker || !svg.clientWidth) return path.removeAttribute('d')
      const frame = svg.getBoundingClientRect()
      const a = Array.from(marker.getClientRects()).at(-1) ?? marker.getBoundingClientRect()
      const left = page.getBoundingClientRect()
      const side = a.top < left.top ? 'above' : a.bottom > left.bottom ? 'below' : null
      if (side !== edge) setEdge(side)
      if (!source || side !== edge) return path.removeAttribute('d')
      const b = source.getBoundingClientRect()
      const right = (source.closest('.rd-context') ?? detail).getBoundingClientRect()
      const top = Math.max(
        b.top,
        right.top,
        detail.querySelector('.rd-context > .rd-heading')?.getBoundingClientRect().bottom ?? 0,
      )
      const bottom = Math.min(b.bottom, right.bottom)
      if (top >= bottom) return path.removeAttribute('d')
      const endX = b.left - frame.left
      const endY = (top + bottom) / 2 - frame.top
      if (pin.current) {
        const rect = pin.current.getBoundingClientRect()
        const x = rect.right - frame.left
        const y = rect.top + rect.height / 2 - frame.top
        const mid = (x + endX) / 2
        path.setAttribute('d', `M${x} ${y} C${mid} ${y} ${mid} ${endY} ${endX} ${endY}`)
        return
      }
      const bend = left.right - frame.left - 14
      const startX = (id ? a.left + a.width / 2 : a.right) - frame.left
      const startY = Math.min(a.bottom + 12, left.bottom - 1) - frame.top
      const corner = Math.max(0, Math.min(5, startY - (a.bottom - frame.top)))
      const handle = (endX - bend) * 0.6
      path.setAttribute(
        'd',
        `M${startX} ${a.bottom - frame.top} V${startY - corner} q0 ${corner} ${corner} ${corner} H${bend} C${bend + handle} ${startY} ${endX - handle} ${endY} ${endX} ${endY}`,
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
    <>
      <svg className="rd-connector" aria-hidden ref={ref}>
        <path pathLength="1" />
      </svg>
      {edge && (
        <button
          ref={pin}
          className="rd-pin"
          data-edge={edge}
          onClick={returnToMarker}
          aria-label={`Jump to ${id ? 'finding ' + id : 'sentence'} ${edge}`}
          title="Jump back to the note"
        >
          <ArrowUp aria-hidden />
          {id}
        </button>
      )}
    </>
  )
}
