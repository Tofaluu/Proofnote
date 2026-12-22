import { timingSafeEqual } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { api } from '../server/api.ts'

const review = api(process.env.GEMINI_API_KEY, true, true)

export default function handler(req: IncomingMessage, res: ServerResponse) {
  const code = process.env.DAYONE_ACCESS_CODE
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Content-Type', 'application/json')
  if (!process.env.GEMINI_API_KEY?.trim() || !code || code.length < 24)
    return res.writeHead(503).end(JSON.stringify({ error: 'Live review unavailable.' }))

  if (req.method === 'GET' && !req.headers.authorization)
    return res.end(JSON.stringify({ locked: true, available: false }))

  const expected = Buffer.from('Bearer ' + code)
  const supplied = Buffer.from(req.headers.authorization ?? '')
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied))
    return res.writeHead(401).end(JSON.stringify({ error: 'Invalid access code.' }))

  return review(req, res, () => res.writeHead(404).end())
}
