import type { Connect } from 'vite'
import { model } from './client.ts'
import { reviewVisit } from './fidelity.ts'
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

export function api(rawKey: string | undefined): Connect.NextHandleFunction {
  const key = rawKey?.trim()
  let busy = false
  return async (req, res, next) => {
    if (req.url !== '/api/review') return next()
    const reply = (code: number, data: unknown) => {
      res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify(data))
    }
    if (req.method === 'GET') return reply(200, { available: !!key, model })
    if (req.method !== 'POST') return reply(405, { error: 'Use POST.' })
    if (!key)
      return reply(503, { error: 'Live review needs a server key. The recorded example is available.' })
    if (req.headers.origin && req.headers.origin !== 'http://' + req.headers.host)
      return reply(403, { error: 'Open the local app to review a note.' })
    if (req.headers['content-type']?.split(';')[0].trim().toLowerCase() !== 'application/json')
      return reply(415, { error: 'Expected JSON.' })
    if (busy) return reply(429, { error: 'A review is running. Try again in a moment.' })

    try {
      const chunks: Buffer[] = []
      let bytes = 0
      for await (const chunk of req) {
        bytes += chunk.length
        if (bytes > 300_000) return reply(413, { error: 'Input too long.' })
        chunks.push(chunk)
      }
      const body = new TextDecoder('utf8', { fatal: true }).decode(Buffer.concat(chunks))
      const input = visitSchema.safeParse(JSON.parse(body))
      if (!input.success)
        return reply(400, { error: 'Provide both a transcript and a note within the limits.' })
      const { transcript, note } = input.data
      if (looksIdentifiable(transcript + '\n' + note))
        return reply(400, { error: 'Possible personal details detected. Only use fictional text.' })
      if (busy) return reply(429, { error: 'A review is running. Try again in a moment.' })
      busy = true
      try {
        reply(200, await reviewVisit(input.data, key))
      } catch {
        reply(502, { error: 'Live review failed or returned unusable findings. No changes made. Try again.' })
      } finally {
        busy = false
      }
    } catch {
      reply(400, { error: 'Could not read the request.' })
    }
  }
}
