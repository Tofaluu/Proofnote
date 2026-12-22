import assert from 'node:assert/strict'
import { EventEmitter, once } from 'node:events'
import { createServer } from 'node:http'
import test, { type TestContext } from 'node:test'
import { api } from '../server/api.ts'
import { noteLimit, transcriptLimit } from '../src/domain/input.ts'

const localFetch = globalThis.fetch
const visit = { transcript: 'Patient: I feel better.', note: 'Feels better.' }
const valid = JSON.stringify(visit)

test('manual checks validate identifiers, IDs and verdicts before export', async (t) => {
  const app = await serve(t, 'test-key')
  const edits = [{ id: 3, original: visit.note, proposed: 'Better.' }]
  const send = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({
      candidates: [
        {
          finishReason: 'STOP',
          content: { parts: [{ text: JSON.stringify({ results: [{ id: 3, verdict: 'supported' }] }) }] },
        },
      ],
    }),
  )
  for (const bad of [[], [...edits, ...edits], [{ ...edits[0], proposed: 'MRN: 987654' }]]) {
    assert.equal((await app.post(JSON.stringify({ transcript: visit.transcript, edits: bad }))).status, 400)
  }
  assert.equal(send.mock.callCount(), 0)
  const res = await app.post(JSON.stringify({ transcript: visit.transcript, edits }))
  assert.deepEqual(await res.json(), { results: [{ id: 3, verdict: 'supported' }] })
  assert.equal(send.mock.callCount(), 1)
})

async function serve(t: TestContext, key: string | undefined) {
  const handler = api(key)
  const server = createServer((req, res) => handler(req, res, () => res.writeHead(404).end()))
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => {
    server.close()
  })
  const address = server.address()
  assert.ok(address && typeof address === 'object')
  const origin = 'http://127.0.0.1:' + address.port
  const url = origin + '/api/review'
  return {
    status: () => localFetch(url),
    post: (body: BodyInit, headers = {}) =>
      localFetch(url, {
        method: 'POST',
        body,
        headers: { origin, 'Content-Type': 'application/json', ...headers },
      }),
  }
}

test('missing credentials keep live review disabled', async (t) => {
  const send = t.mock.method(globalThis, 'fetch', async () => new Response())
  for (const key of [undefined, '   ']) {
    const app = await serve(t, key)
    const status = await app.status()
    assert.equal(status.headers.get('cache-control'), 'no-store')
    assert.equal((await status.json()).available, false)
    assert.equal((await app.post(valid)).status, 503)
  }
  assert.equal(send.mock.callCount(), 0)
})

test('rejects invalid, oversized and identifiable input before contacting the provider', async (t) => {
  const send = t.mock.method(globalThis, 'fetch', async () => new Response())
  const { post } = await serve(t, 'dummy')
  assert.equal((await post(valid, { origin: 'https://example.org' })).status, 403)
  assert.equal((await post(valid, { 'Content-Type': 'text/plain' })).status, 415)
  assert.equal((await post('界'.repeat(110_000))).status, 413)
  const corrupt = Buffer.from(valid)
  corrupt[valid.indexOf('Patient')] = 255
  assert.equal((await post(corrupt)).status, 400)
  for (const body of [
    '{',
    JSON.stringify({ note: visit.note }),
    ...[
      { note: ' ' },
      { extra: true },
      { transcript: 'MRN: 12345' },
      { note: 'test@example.org' },
      { transcript: 't'.repeat(transcriptLimit + 1) },
      { note: 'n'.repeat(noteLimit + 1) },
    ].map((change) => JSON.stringify({ ...visit, ...change })),
  ]) {
    const response = await post(body)
    assert.equal(response.status, 400)
    assert.doesNotMatch(await response.text(), /Feels better|MRN|example.org/)
  }
  assert.equal(send.mock.callCount(), 0)
})

test(
  'one review at a time, safe failure and successful retry at both field limits',
  { timeout: 5000 },
  async (t) => {
    const events = new EventEmitter()
    let fail = true
    const send = t.mock.method(globalThis, 'fetch', async () => {
      if (fail) {
        events.emit('started')
        await once(events, 'release')
        throw new Error('dummy ' + valid)
      }
      return Response.json({
        candidates: [
          {
            finishReason: 'STOP',
            content: { parts: [{ text: '{"findings":[]}' }] },
          },
        ],
      })
    })
    const { post, status } = await serve(t, 'dummy')
    assert.doesNotMatch(await (await status()).text(), /dummy/)
    const first = post(valid)
    await once(events, 'started')
    try {
      assert.equal((await post(valid)).status, 429)
      assert.equal(send.mock.callCount(), 1)
    } finally {
      events.emit('release')
    }
    const failed = await first
    assert.equal(failed.status, 502)
    assert.equal(failed.headers.get('cache-control'), 'no-store')
    assert.doesNotMatch(await failed.text(), /dummy|Feels better/)
    fail = false
    const retry = await post(
      JSON.stringify({
        transcript: '界'.repeat(transcriptLimit),
        note: 'n'.repeat(noteLimit),
      }),
      { 'Content-Type': 'Application/JSON; charset=utf-8' },
    )
    assert.equal(retry.status, 200)
    assert.deepEqual((await retry.json()).findings, [])
  },
)
