import type { Analysis, Visit } from './domain/types'
import { looksIdentifiable, noteLimit, transcriptLimit } from './domain/input'

export function warningFor({ note, transcript }: Visit) {
  if (note.length > noteLimit || transcript.length > transcriptLimit)
    return 'Shorten the text to fit the limits shown.'
  if (looksIdentifiable(note + '\n' + transcript))
    return 'Possible personal details detected. Use fictional text only.'
  return ''
}

// Memory only, cleared on refresh. The server checks access on every request.
let token = ''
export function reviewStatus() {
  return fetch('/api/review', { headers: token ? { Authorization: 'Bearer ' + token } : {} })
}
export async function unlock(code: string) {
  const response = await fetch('/api/review', { headers: { Authorization: 'Bearer ' + code } })
  if (!response.ok || !(await response.json()).available) throw Error('Access denied')
  token = code
}

type Edit = { id: number; original: string; proposed: string }
async function postReview(input: Visit | { transcript: string; edits: Edit[] }) {
  const response = await fetch('/api/review', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
    body: JSON.stringify(input),
  })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error || 'Review failed')
  return result
}

export function liveReview(visit: Visit): Promise<Analysis> {
  return postReview(visit)
}

export async function checkManual(transcript: string, edits: Edit[]) {
  const { results } = await postReview({ transcript, edits })
  if (!Array.isArray(results) || results.length !== edits.length) throw Error('Incomplete edit check')
  return edits
    .filter((edit) => !results.some((r) => r.id === edit.id && r.verdict === 'supported'))
    .map((e) => e.id)
}
