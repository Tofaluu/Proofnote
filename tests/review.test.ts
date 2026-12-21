import test from 'node:test'
import assert from 'node:assert/strict'
import { ground, segments, unresolved } from '../src/domain/review.ts'
import { looksIdentifiable, visitSchema } from '../src/domain/input.ts'
import type { Finding, Review } from '../src/domain/types.ts'

const visit = { transcript: 'She said Thursday. Once only.', note: 'History\nMonday. Once.' }
const finding: Finding = {
  kind: 'conflict', title: 'Day', urgent: false, noteQuote: 'Monday.', afterQuote: '',
  suggestion: 'Thursday.', checks: [{ label: 'Day', quote: 'Thursday.', explanation: 'Different day' }],
}
const gap: Finding = { ...finding, kind: 'omission', noteQuote: '', afterQuote: 'Monday.', suggestion: 'Added.' }
const apply = { action: 'apply', text: '' } as const
function render(findings: Finding[], review: Review) {
  const issues = ground(visit, { findings })
  return segments(visit.note, issues, review).map(s => s.text).join('')
}

test('original offsets survive insertion, manual edits and out of order findings', () => {
  assert.equal(render([gap, finding], {}), visit.note)
  assert.equal(render([gap, finding], { 1: apply, 2: apply }), 'History\nThursday. Added. Once.')
  assert.equal(render([finding], {1: {action:'edit', text:'Earlier this week.'}}), 'History\nEarlier this week. Once.')
  assert.equal(render([{ ...gap, afterQuote: '' }], {1: apply}), visit.note + ' Added.')
})

test('a single missing or repeated check blocks the entire replacement', () => {
  for (const quote of ['e', 'Thursday!', '']) {
    const bad = { ...finding, checks: [...finding.checks, { ...finding.checks[0], quote }] }
    assert.equal(render([bad], {1:apply}), visit.note)
  }
})

test('unlinked, unsupported, uncertain and urgent findings cannot patch text', () => {
  for (const change of [{noteQuote:'unknown'}, {noteQuote:'o'}, {urgent:true},
    {kind:'unsupported'}, {kind:'uncertain'}, {suggestion:''}] as const) {
    const f = {...finding,...change}
    assert.equal(render([f], {1: apply}), visit.note)
    assert.equal(render([f], {1:{action:'edit',text:'override'}}), visit.note)
    assert.equal(ground(visit,{findings:[f]})[0].suggestion,'')
  }
})

test('overlapping ranges, shared insertion points and ambiguous anchors are read-only', () => {
  const chain = ['Monday','day. O','Once.'].map(noteQuote => ({...finding, noteQuote}))
  for (const findings of [chain, [gap,gap], [{ ...gap, afterQuote: 'missing' }]]) {
    assert.ok(ground(visit,{findings}).every(i=>i.blocked))
    assert.equal(render(findings, {1: apply, 2: apply, 3: apply}), visit.note)
  }
})

test('deferring or leaving an item untouched keeps it open', () => {
  const issues = ground(visit, { findings:[finding, gap] })
  assert.equal(unresolved(issues, {1:{action:'defer',text:''}}).length, 2)
  assert.equal(unresolved(issues, {1:{action:'keep',text:''},2:apply}).length, 0)
  assert.equal(render([], {}), visit.note)
})

test('reject empty or oversized documents and flag common identifiers', () => {
  assert.ok(!visitSchema.safeParse({ ...visit, transcript:'   ' }).success)
  assert.ok(!visitSchema.safeParse({ ...visit, note:'x'.repeat(16001) }).success)
  assert.ok(looksIdentifiable('MRN: A-122'))
  assert.ok(looksIdentifiable('test@example.com'))
  assert.ok(!looksIdentifiable(visit.transcript))
})
