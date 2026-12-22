import { z } from 'zod'

export class ProviderRefusal extends Error {
  constructor(status: number) {
    super('Could not complete the note review. Please try again.')
    this.status = status
  }
  readonly status: number
}

export const model = 'gemini-4-helium'
const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`

export async function requestJson<T>(
  apiKey: string,
  instructions: string,
  records: unknown,
  schema: z.ZodType<T>,
  {
    thinkingLevel = 'minimal',
    timeoutMs = 60_000,
  }: { thinkingLevel?: 'low' | 'minimal'; timeoutMs?: number } = {},
): Promise<T> {
  const generationConfig = {
    thinkingConfig: { thinkingLevel },
    responseMimeType: 'application/json',
    responseJsonSchema: z.toJSONSchema(schema),
  }

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      redirect: 'error',
      signal: AbortSignal.timeout(timeoutMs),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: instructions }] },
        contents: [{ role: 'user', parts: [{ text: JSON.stringify(records) }] }],
        generationConfig,
      }),
    })
    if (response.status >= 400 && response.status < 500) throw new ProviderRefusal(response.status)
    if (!response.ok) throw new Error()
    const candidate = (await response.json()).candidates?.[0]
    if (candidate?.finishReason !== 'STOP') throw new Error()
    const raw = candidate.content.parts
      .filter((part: { thought?: boolean }) => !part.thought)
      .map((part: { text: string }) => part.text)
      .join('')
    return schema.parse(JSON.parse(raw))
  } catch (error) {
    if (error instanceof ProviderRefusal) throw error
    // Provider errors and schema diagnostics may contain record text.
    throw new Error('Could not complete the note review. Please try again.')
  }
}
