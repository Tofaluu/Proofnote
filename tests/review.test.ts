import test from 'node:test'
import assert from 'node:assert/strict'
import { ground, segments, unresolved } from '../src/domain/review.ts'
import { looksIdentifiable } from '../src/domain/input.ts'
import { visitSchema } from '../server/api.ts'
import type { Finding, Review } from '../src/domain/types.ts'

const visit = { transcript: 'She said Thursday. Once only.', note: 'History\nMonday. Once.' }
const finding: Finding = {
  kind: 'conflict',
  title: 'Day',
  urgent: false,
  noteQuote: 'Monday.',
  afterQuote: '',
  suggestion: 'Thursday.',
  checks: [{ label: 'Day', quote: 'Thursday.', explanation: 'Different day' }],
}
const gap: Finding = {
  ...finding,
  kind: 'omission',
  noteQuote: '',
  afterQuote: 'Monday.',
  suggestion: 'Added.',
}
const apply = { action: 'apply', text: '' } as const
function render(findings: Finding[], review: Review) {
  const issues = ground(visit, { findings })
  return segments(visit.note, issues, review)
    .map((s) => s.text)
    .join('')
}

test('original offsets survive insertion, manual edits and out of order findings', () => {
  assert.equal(render([gap, finding], {}), visit.note)
  assert.equal(render([gap, finding], { 1: apply, 2: apply }), 'History\nThursday. Added. Once.')
  assert.equal(
    render([finding], { 1: { action: 'edit', text: 'Earlier this week.' } }),
    'History\nEarlier this week. Once.',
  )
  assert.equal(render([{ ...gap, afterQuote: '' }], { 1: apply }), visit.note + ' Added.')
})

test('a single missing or repeated check blocks the entire replacement', () => {
  for (const quote of ['e', 'Thursday!', '']) {
    const bad = { ...finding, checks: [...finding.checks, { ...finding.checks[0], quote }] }
    assert.equal(render([bad], { 1: apply }), visit.note)
  }
})

test('unlinked, unsupported, uncertain and urgent findings cannot apply a model patch', () => {
  for (const change of [
    { noteQuote: 'unknown' },
    { noteQuote: 'o' },
    { urgent: true },
    { kind: 'unsupported' },
    { kind: 'uncertain' },
    { suggestion: '' },
  ] as const) {
    const f = { ...finding, ...change }
    assert.equal(render([f], { 1: apply }), visit.note)
    if (f.noteQuote !== finding.noteQuote) {
      assert.equal(render([f], { 1: { action: 'edit', text: 'override' } }), visit.note)
    }
    assert.equal(ground(visit, { findings: [f] })[0].suggestion, '')
  }
})

test('priority requires a linked human correction, never acknowledgement or a model patch', () => {
  const urgent = { ...finding, urgent: true }
  const issues = ground(visit, { findings: [urgent] })
  for (const action of ['keep', 'apply', 'defer'] as const)
    assert.equal(unresolved(issues, { 1: { action, text: 'Thursday.' } }).length, 1)
  for (const text of ['', ' Monday. ', '\u200b', 'Mon\u200bday.'])
    assert.equal(unresolved(issues, { 1: { action: 'edit', text } }).length, 1)
  const manual: Review = { 1: { action: 'edit', text: 'Thursday.' } }
  assert.equal(unresolved(issues, manual).length, 0)
  assert.equal(render([urgent], manual), 'History\nThursday. Once.')
  for (const f of [
    { ...urgent, checks: [] },
    { ...urgent, kind: 'uncertain' as const },
    { ...urgent, noteQuote: 'not in note' },
  ]) {
    const blocked = ground(visit, { findings: [f] })
    assert.equal(unresolved(blocked, manual).length, 1)
    assert.equal(render([f], manual), visit.note)
  }
})

test('uncertainty allows only human wording at a unique note location', () => {
  const unclear = { ...finding, kind: 'uncertain' } as const
  assert.equal(
    render([unclear], { 1: { action: 'edit', text: 'Date unconfirmed.' } }),
    'History\nDate unconfirmed. Once.',
  )
  assert.equal(render([unclear, finding], { 1: { action: 'edit', text: 'Date unconfirmed.' } }), visit.note)
})

test('a unique substring inside a word or number is not a valid anchor', () => {
  const dose = { ...finding, noteQuote: '5 mg.', suggestion: '10 mg.' }
  for (const note of ['Dose 15 mg.', 'Dose 0.5 mg.', 'Dose 1/5 mg.']) {
    const issues = ground({ ...visit, note }, { findings: [dose] })
    assert.ok(issues[0].blocked)
    assert.equal(
      segments(note, issues, { 1: apply })
        .map((s) => s.text)
        .join(''),
      note,
    )
  }
  const partial = { ...finding, checks: [{ ...finding.checks[0], quote: 'day.' }] }
  assert.equal(render([partial], { 1: apply }), visit.note)
})

test('partial numbers and split characters are not evidence or note targets', () => {
  for (const [note, noteQuote] of [
    ['Dose .5 mg.', '5 mg.'],
    ['Dose 1–5 mg.', '5 mg.'],
    ['Dose ５．５ mg.', '５ mg.'],
    ['Dose ٥.5 mg.', '5 mg.'],
    ['Dose 1/2 mg.', '/2 mg.'],
    ['🫀', '\ud83e'],
  ]) {
    const [target] = ground({ ...visit, note }, { findings: [{ ...finding, noteQuote }] })
    assert.equal(target.span, null)
    const checks = [{ ...finding.checks[0], quote: noteQuote }]
    assert.ok(ground({ ...visit, transcript: note }, { findings: [{ ...finding, checks }] })[0].blocked)
  }
})

test('insertions cannot split a sentence, a negation or a measurement', () => {
  for (const afterQuote of ['No', 'Dose 5', 'Measured 1.']) {
    const note = 'No fever. Dose 5 mg. Measured 1.5 kg.'
    assert.ok(ground({ ...visit, note }, { findings: [{ ...gap, afterQuote }] })[0].blocked)
  }
})

test('overlapping ranges, shared insertion points and ambiguous anchors are read-only', () => {
  const chain = ['History\nMonday', 'Monday. Once', 'Once.'].map((noteQuote) => ({ ...finding, noteQuote }))
  for (const findings of [chain, [gap, gap], [{ ...gap, afterQuote: 'missing' }]]) {
    assert.ok(ground(visit, { findings }).every((i) => i.blocked))
    assert.equal(render(findings, { 1: apply, 2: apply, 3: apply }), visit.note)
  }
})

test('deferring or leaving an item untouched keeps it open', () => {
  const issues = ground(visit, { findings: [finding, gap] })
  assert.equal(unresolved(issues, { 1: { action: 'defer', text: '' } }).length, 2)
  assert.equal(unresolved(issues, { 1: { action: 'keep', text: '' }, 2: apply }).length, 0)
  assert.equal(render([], {}), visit.note)
})

test('reject empty or oversized documents and flag common identifiers', () => {
  assert.ok(!visitSchema.safeParse({ ...visit, transcript: '   ' }).success)
  assert.ok(!visitSchema.safeParse({ ...visit, note: 'x'.repeat(16001) }).success)
  assert.ok(looksIdentifiable('MRN: A-122'))
  assert.ok(looksIdentifiable('test@example.com'))
  assert.ok(!looksIdentifiable(visit.transcript))
})
