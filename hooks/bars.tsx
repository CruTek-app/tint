// The small bars under the prompt. Only what Claude Code reported is drawn:
// no price list, no guessed numbers.

import type { Elements, RenderElement } from 'claude-code'

import type { TintMeter, TintTotals } from '../types'
import { bandOf, marksFor, type Band, type Marks } from './marks'

const COLORS: Readonly<Record<Band, string>> = { green: '#23A263', yellow: '#CC8F00', red: '#DB4437' }
const NAMES: Readonly<Record<string, string>> = { five_hour: '5h', seven_day: 'Week', spend_limit: 'Spend' }

type Piece = { text: string; color?: string; isDim?: true }

export const short = (n: number) =>
  n < 1000 ? String(n) : n < 1e6 ? `${(Math.floor(n / 100) / 10).toFixed(n < 100_000 ? 1 : 0)}k` : `${(Math.floor(n / 1e4) / 100).toFixed(2)}M`

export const money = (usd: number) => (usd < 0.01 ? 'under $0.01' : `$${usd.toFixed(2)}`)

function bar(name: string, share: number, color: string, cells: number, after = ''): Piece[] {
  const filled = share >= 1 ? cells : share <= 0 ? 0 : Math.max(1, Math.min(cells - 1, Math.round(share * cells)))
  const percent = share < 1 ? Math.min(99, Math.round(share * 100)) : Math.round(share * 100)

  return [
    { text: `${name} ` },
    ...(cells === 0 ? [] : [{ text: '█'.repeat(filled), color }, { text: `${'░'.repeat(cells - filled)} `, isDim: true } as const]),
    { text: `${percent}%${after}` },
  ]
}

/** The chat, then each limit the account reports (an API key has none). */
function barLine(meter: TintMeter, marks: Marks, now: number, cells: number): Piece[] {
  const own = marksFor(marks, meter.window)
  const parts: Piece[][] = [
    meter.tokens === null
      ? [{ text: 'Chat no reading yet', isDim: true }]
      : bar('Chat', meter.tokens / own.full, COLORS[bandOf(meter.tokens, own)], cells, ` ${short(meter.tokens)}`),
    ...meter.limits
      .filter(one => one.resetsAt === null || one.resetsAt > now)
      .map(one => bar(NAMES[one.kind] ?? one.kind, one.used / 100, COLORS[one.used > 85 ? 'red' : one.used >= 70 ? 'yellow' : 'green'], cells)),
  ]

  return parts.flatMap((part, i) => (i === 0 ? part : [{ text: '  ' }, ...part]))
}

/** This chat's tokens and dollars. */
function costLine(meter: TintMeter, totals: TintTotals | null): Piece[] {
  const words: string[] = []

  if (totals !== null) {
    words.push(`Tokens: ${short(totals.input)} in, ${short(totals.output)} out`)
    if (totals.cacheRead + totals.cacheWrite > 0) {
      words.push(`cache ${short(totals.cacheRead)} read, ${short(totals.cacheWrite)} written`)
    }
  }
  if (meter.usd !== null && meter.usd > 0) {
    // With plan limits showing, the dollars are not a bill: say what they are.
    words.push(`${money(meter.usd)} ${meter.limits.length > 0 ? 'at API prices' : 'this chat'} (estimate${meter.hasUnknownPrice ? ', a price is unknown' : ''})`)
  }

  return words.length === 0 ? [] : [{ text: words.join(' · '), isDim: true }]
}

const widthOf = (pieces: Piece[]) => pieces.reduce((sum, one) => sum + [...one.text].length, 0)

export function drawBars(
  { Box, Text }: Elements['terminal'],
  below: RenderElement | null,
  meter: TintMeter,
  totals: TintTotals | null,
  marks: Marks,
  now: number,
  columns: number,
  maxRows: number,
): RenderElement {
  const room = Math.max(1, columns - 4)
  const first = [12, 8, 5, 0].map(cells => barLine(meter, marks, now, cells)).find(one => widthOf(one) <= room) ?? barLine(meter, marks, now, 0)
  const lines = [first, costLine(meter, totals)].filter(one => one.length > 0).slice(0, Math.max(0, maxRows))

  return (
    <Box flexDirection="column">
      {below}
      {lines.map(pieces => (
        <Text wrap="truncate">
          {pieces.map(piece => (
            <Text color={piece.color} dimColor={piece.isDim === true}>{piece.text}</Text>
          ))}
        </Text>
      ))}
    </Box>
  )
}
