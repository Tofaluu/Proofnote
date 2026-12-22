export type Visit = { transcript: string; note: string }

export type Check = {
  label: string
  quote: string
  explanation: string
}

export type Finding = {
  kind: 'conflict' | 'unsupported' | 'omission' | 'uncertain'
  urgent: boolean
  title: string
  noteQuote: string
  afterQuote: string
  suggestion: string
  hold?: 'certainty' | 'lost' | 'changed' | 'unclear' | 'unavailable'
  checks: Check[]
}

export type Analysis = { findings: Finding[]; links?: import('./sources').SourceLink[] }

export type Span = { start: number; end: number }

export type Evidence = Check & { span: Span | null }

export type Issue = Omit<Finding, 'checks'> & {
  id: number
  checks: Evidence[]
  span: Span | null
  blocked: string | null
  canRewrite: boolean
}

export type Decision = { action: 'apply' | 'keep' | 'edit' | 'defer'; text: string }
export type Review = Partial<Record<number, Decision>>
