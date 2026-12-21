export const transcriptLimit = 40000
export const noteLimit = 16000

// Tripwire for obvious identifiers only. It cannot certify de-identification.
export function looksIdentifiable(text: string) {
  const recordNumber = /\b(?:MRN|DOB|medical record (?:number|no)|date of birth)\b\s*[:#=-]?\s*[A-Z-]*\d/i
  const contact = /[\w.+-]@[\w.-]+\.[a-z]{2,}|\b\d{3}-\d{2}-\d{4}\b/i
  return recordNumber.test(text) || contact.test(text)
}
