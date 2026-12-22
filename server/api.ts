import type { Connect } from 'vite'
import { model, ProviderRefusal } from './client.ts'
import { checkEdits, reviewVisit } from './fidelity.ts'
import { auditClaims } from './claims.ts'
import { analyze } from './gemini.ts'
import { reconcile } from './reconcile.ts'
import { linkSources } from '../src/domain/sources.ts'
import { z } from 'zod'
import { looksIdentifiable, noteLimit, transcriptLimit } from '../src/domain/input.ts'

const record = (max: number) =>
  z
    .string()
    .max(max)
    .refine((text) => Boolean(text.trim()))
export const visitSchema = z.strictObject({
  transcript: record(transcriptLimit),
  note: record(noteLimit),
})

const manualSchema = z
  .strictObject({
    transcript: record(transcriptLimit),
    edits: z
      .array(
        z.strictObject({
          id: z.number().int().positive(),
          original: z.string().max(noteLimit),
          proposed: record(noteLimit),
        }),
      )
      .min(1)
      .max(100),
  })
  .refine(
    ({ edits }) =>
      new Set(edits.map((e) => e.id)).size === edits.length &&
      edits.reduce((sum, e) => sum + e.proposed.length + e.original.length, 0) <= 2 * noteLimit,
  )
const requestSchema = z.union([visitSchema, manualSchema])

// Retry a failed stage once. Never retry a completed clinical judgment.
export async function retryStage<T>(run: () => Promise<T>, started: number) {
  try {
    return await run()
  } catch (error) {
    if (error instanceof ProviderRefusal || Date.now() - started > 30000) throw error
    return run()
  }
}

export function api(rawKey: string | undefined, claims = false, hosted = false): Connect.NextHandleFunction {
  const key = rawKey?.trim()
  let busy = false
  return async (req, res, next) => {
    if (!hosted && req.url !== '/api/review') return next()
    const reply = (code: number, data: unknown) => {
      res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify(data))
    }
    if (req.method === 'GET') return reply(200, { available: !!key, model, claims })
    if (req.method !== 'POST') return reply(405, { error: 'Use POST.' })
    if (!key)
      return reply(503, { error: 'Live review needs a server key. The recorded example is available.' })
    if (req.headers.origin && req.headers.origin !== (hosted ? 'https://' : 'http://') + req.headers.host)
      return reply(403, { error: 'Open the app to review a note.' })
    if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json')
      return reply(415, { error: 'Expected JSON.' })
    if (busy) return reply(429, { error: 'A review is running. Try again in a moment.' })

    try {
      const parsed = hosted && 'body' in req ? req.body : undefined
      const chunks: Buffer[] = []
      let bytes = 0
      if (parsed === undefined)
        for await (const chunk of req) {
          bytes += chunk.length
          if (bytes > 300_000) return reply(413, { error: 'Input too long.' })
          chunks.push(chunk)
        }
      const body =
        parsed === undefined
          ? new TextDecoder('utf8', { fatal: true }).decode(Buffer.concat(chunks))
          : JSON.stringify(parsed)
      if (!body || Buffer.byteLength(body) > 300_000) return reply(413, { error: 'Input too long.' })
      const input = requestSchema.safeParse(JSON.parse(body))
      if (!input.success)
        return reply(400, { error: 'Provide both a transcript and a note within the limits.' })
      const { transcript } = input.data
      const note =
        'edits' in input.data
          ? input.data.edits.flatMap((e) => [e.original, e.proposed]).join('\n')
          : input.data.note
      if (looksIdentifiable(transcript + '\n' + note))
        return reply(400, { error: 'Possible personal details detected. Only use fictional text.' })
      if (busy) return reply(429, { error: 'A review is running. Try again in a moment.' })
      busy = true
      try {
        const visit = input.data
        if ('edits' in visit) {
          const results = await checkEdits(transcript, visit.edits, key)
          return reply(200, { results: Array.from(results, ([id, verdict]) => ({ id, verdict })) })
        }
        if (!claims) return reply(200, await reviewVisit(visit, key))
        // Complete both checks before releasing the request lock. Never treat
        // an incomplete claim audit as an empty list of discrepancies.
        const started = Date.now()
        const [original, extra] = await Promise.allSettled([
          retryStage(() => analyze(visit, key), started),
          retryStage(() => auditClaims(visit, key), started),
        ])
        for (const stage of [original, extra]) {
          if (stage.status === 'rejected' && stage.reason instanceof ProviderRefusal) throw stage.reason
        }
        if (original.status === 'rejected' || extra.status === 'rejected')
          return reply(502, {
            error:
              (extra.status === 'rejected' ? 'The claim check' : 'The discrepancy check') +
              ' did not return a usable result. No changes made. Try again.',
          })
        reply(200, {
          ...(await reconcile(visit, original.value, extra.value.findings, key)),
          links: linkSources(visit, extra.value.audit.rows),
        })
      } catch (error) {
        if (error instanceof ProviderRefusal)
          return reply(503, {
            error:
              error.status === 402
                ? 'Live review is unavailable. The Gemini project needs billing attention. The recorded example still works.'
                : 'Gemini declined this request. Live review is unavailable. The recorded example still works.',
          })
        reply(502, { error: 'Live review failed or returned unusable findings. No changes made. Try again.' })
      } finally {
        busy = false
      }
    } catch {
      reply(400, { error: 'Could not read the request.' })
    }
  }
}
