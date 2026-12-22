import assert from 'node:assert/strict'
import test from 'node:test'
import { readClaims, records, supplement } from '../server/claims.ts'
import { mergeClaims } from '../server/reconcile.ts'
import { retryStage } from '../server/api.ts'
import { ground } from '../src/domain/review.ts'
import { linkSources } from '../src/domain/sources.ts'
import type { Finding } from '../src/domain/types.ts'

test('source links retain exact offsets for repeated text and deduplicate transcript turns', () => {
  const input = { note: 'Café today. Café today.\r\nUnlinked.', transcript: '  A: Yes.\r\n\r\nB: Yes.  ' }
  const links = linkSources(input, [
    { id: 2, facts: [{ sources: [3, 2] }, { sources: [2, 1] }] },
    { id: 1, facts: [{ sources: [2] }] },
  ])
  assert.deepEqual(
    links.map((l) => l.start),
    [0, 12, 25],
  )
  assert.deepEqual(
    links.map((l) => l.sources.map((s) => input.transcript.slice(s.start, s.end))),
    [['B: Yes.'], ['A: Yes.', 'B: Yes.'], []],
  )
})

const visit = {
  note: 'History\nPain is absent. No follow-up arranged.',
  transcript: 'A: Pain is better.\nB: We will call.',
}
const input = records(visit)
const pain = {
  claim: 'Pain absent',
  sources: [1],
  status: 'overstated' as const,
  reason: 'Better does not establish absence.',
}
const plan = {
  claim: 'No call planned',
  sources: [2],
  status: 'contradicted' as const,
  reason: 'A call was planned.',
}
const rows = [
  { id: 1, facts: [] },
  { id: 3, facts: [plan] },
  { id: 2, facts: [pain] },
]

test('claim evidence comes from numbered source turns even if audit rows are reordered', () => {
  const gaps = readClaims(input, { rows })
  assert.deepEqual(
    gaps.map((f) => f.noteQuote),
    ['Pain is absent.', 'No follow-up arranged.'],
  )
  const issues = ground(visit, { findings: gaps })
  assert.equal(issues[1].checks[0].quote, 'B: We will call.')
  assert.ok(issues.every((i) => i.blocked && !i.suggestion))
})

test('reject incomplete or duplicate units, impossible references and unsupported passes', () => {
  for (const bad of [
    rows.slice(1),
    [rows[0], rows[0], rows[2]],
    rows.map((r) => ({ ...r, facts: [] })),
    [...rows.slice(0, 2), { id: 2, facts: [{ ...pain, sources: [9] }] }],
    [...rows.slice(0, 2), { id: 2, facts: [{ ...pain, status: 'supported' as const, sources: [] }] }],
  ]) {
    assert.throws(() => readClaims(input, { rows: bad }))
  }
})

test('context can add separate sources without removing conflicting evidence', () => {
  const fact = { claim: 'Call planned', status: 'supported' as const, sources: [2, 1], reason: '' }
  const result = supplement(input, { rows }, { rows: [{ id: 2, facts: [fact] }] })
  assert.equal(result.findings.length, 2)
  const link = linkSources(visit, result.audit.rows)[1]
  assert.deepEqual(
    link.claims.map((c) => c.lines),
    [[0], [0, 1]],
  )
  assert.equal(link.claims[0].gap, pain.reason)
  assert.equal(link.claims[1].gap, null)
  assert.throws(() => supplement(input, { rows }, { rows: [{ id: 99, facts: [fact] }] }))
  assert.throws(() => supplement(input, { rows }, { rows: [{ id: 1, facts: [{ ...fact, sources: [88] }] }] }))
})

test('a contradicted detail cannot override an unsupported detail in the same sentence', () => {
  const mixed = { id: 2, facts: [plan, { ...pain, status: 'unconfirmed' as const }] }
  const audit = { rows: [rows[0], rows[1], mixed] }
  const [finding] = readClaims(input, audit)
  assert.equal(finding.kind, 'unsupported')
  const [merged] = mergeClaims(
    visit,
    { findings: [{ ...finding, kind: 'conflict', suggestion: 'replacement' }] },
    [finding],
  ).findings
  assert.equal(merged.kind, 'unsupported')
  assert.deepEqual(
    merged.checks.map((c) => c.quote),
    visit.transcript.split('\n'),
  )
  assert.throws(() =>
    readClaims(input, {
      rows: [rows[0], rows[1], { id: 2, facts: [{ ...pain, claim: 'fragment {"bad":1}' }] }],
    }),
  )
})

test('failed analysis retries once within the time budget', async () => {
  let calls = 0
  const run = async () => {
    calls++
    throw Error('invalid')
  }
  await assert.rejects(retryStage(run, Date.now()))
  assert.equal(calls, 2)
  await assert.rejects(retryStage(run, Date.now() - 31000))
  assert.equal(calls, 3)
})

test('additional claims cannot release an edit or remove priority and omission findings', () => {
  const [extra] = readClaims(input, { rows })
  const original = { ...extra, urgent: true, suggestion: 'unsafe' }
  const omission: Finding = { ...extra, kind: 'omission', noteQuote: '', suggestion: 'New fact.' }
  const merged = mergeClaims(visit, { findings: [original, omission] }, [extra])
  assert.equal(merged.findings.length, 2)
  assert.ok(merged.findings[0].urgent)
  assert.equal(merged.findings[0].suggestion, '')
  assert.deepEqual(merged.findings[1], omission)
})

test('combine overlapping clauses by location, preserve priority and distinct explanations', () => {
  const [one, two] = readClaims(input, { rows })
  const short = {
    ...one,
    noteQuote: 'absent',
    urgent: true,
    checks: [{ label: 'Status', quote: 'Pain is better.', explanation: 'Another detail.' }],
  }
  const merged = mergeClaims(visit, { findings: [short, two] }, [one, one])
  assert.equal(merged.findings.length, 2)
  const [first] = merged.findings
  assert.equal(first.noteQuote, one.noteQuote)
  assert.ok(first.urgent)
  assert.equal(first.checks.length, 1)
  assert.equal(first.checks[0].quote, visit.transcript.split('\n')[0])
  assert.ok(first.checks[0].explanation.includes('Another detail.'))
  assert.ok(ground(visit, merged).every((i) => i.span))
})
