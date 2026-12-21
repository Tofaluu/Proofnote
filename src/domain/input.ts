import { z } from 'zod'

export const transcriptLimit = 40000
export const noteLimit = 16000

const record = (max: number) => z.string().max(max).refine(text => Boolean(text.trim()))
export const visitSchema = z.strictObject({
  transcript: record(transcriptLimit),
  note: record(noteLimit),
})

// Tripwire for obvious identifiers only. It cannot certify de-identification.
export function looksIdentifiable(text: string) {
  return /\b(?:MRN|DOB|medical record (?:number|no)|date of birth)\b\s*[:#=-]?\s*[A-Z-]*\d|[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b\d{3}-\d{2}-\d{4}\b/i.test(text)
}
