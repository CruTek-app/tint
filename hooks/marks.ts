// The same marks and edges as Tape: yellow from `yellow`, red above `red`,
// and a model window smaller than the full mark shrinks them.

export type Marks = { full: number; red: number; yellow: number }
export type Band = 'green' | 'yellow' | 'red'

const positive = (value: unknown, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback

export function marksFrom(options: Readonly<Record<string, unknown>>): Marks {
  const full = positive(options.chatFull, 500_000)
  const red = Math.min(full, positive(options.redAbove, 400_000))

  return { full, red, yellow: Math.min(red, positive(options.yellowFrom, 300_000)) }
}

export function marksFor(marks: Marks, window: number | null): Marks {
  if (window === null || window <= 0 || window >= marks.full) {
    return marks
  }
  if (marks.red < window) {
    return { ...marks, full: window }
  }
  const share = window / marks.full

  return { full: window, red: Math.round(marks.red * share), yellow: Math.round(marks.yellow * share) }
}

export const bandOf = (tokens: number, marks: Marks): Band =>
  tokens > marks.red ? 'red' : tokens >= marks.yellow ? 'yellow' : 'green'
