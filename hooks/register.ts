// Tint: the terminal's background says how full the chat is, and small bars
// under the prompt show the chat, the plan limits and this chat's tokens and cost.
// It calls no model and opens no connection. It writes to this chat's own tab only.
// Your own status line stays: the bars are added under it.

import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { TintMeter, TintTotals } from '../types'
import { drawBars } from './bars'
import { bandOf, marksFor, marksFrom, type Band, type Marks } from './marks'
import { FIND_TTY, TERMINAL_APP, WRITE_OSC } from './scripts'

export const TINTS: Readonly<Record<Band, string>> = { green: '0a/22/11', yellow: '2c/23/00', red: '1a/07/07' }

/** `0a/22/11` as AppleScript's 16-bit numbers. */
const wide = (tint: string): string[] => tint.split('/').map(hex => String(parseInt(hex, 16) * 257))

/** Terminal.app's colors for one tab: what it had before us, and what it reads after our last write. */
type Kept = { own: string[]; ours: string[] }

const same = (a: string[], b: string[]) => a.length === 3 && a.every((n, i) => Math.abs(Number(n) - Number(b[i])) <= 300)

const num = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null)

const meterAtom = atom({ plugin: 'tint', key: 'meter' } as const, null)
const totalsAtom = atom({ plugin: 'tint', key: 'totals' } as const, null)
const barsOffAtom = atom({ plugin: 'tint', key: 'isBarsOff' } as const, false)

const KEPT_CHATS = 40

let marks: Marks = marksFrom({})
let window: number | null = null
let isLive = false
let tokens: number | null = null
let tty: string | null = null
let painted: string | null = null
let line: Promise<unknown> = Promise.resolve()

async function device($: EngineInterface): Promise<string | null> {
  if (tty === null) {
    const found = (await $.process.run(['/bin/sh', '-c', FIND_TTY], { timeoutMs: 5000 })).stdout.trim()
    tty = /^(ttys\d+|pts\/\d+|tty\w+)$/.test(found) ? `/dev/${found}` : null
  }

  return tty
}

/** True when Terminal.app set the color; false sends the caller to the escape code. */
async function terminalApp($: EngineInterface, dev: string, tint: string | null): Promise<boolean> {
  if ((await $.env.get('TERM_PROGRAM')) !== 'Apple_Terminal') {
    return false
  }
  const key = `own:${dev}`
  const kept = (await $.store.get(key)) as Kept | undefined
  const to = tint === null ? kept?.own : wide(tint)

  if (to === undefined) {
    return false
  }
  const run = await $.process.run(['/usr/bin/osascript', '-e', TERMINAL_APP, dev, ...to], { timeoutMs: 5000 })
  const got = run.stdout.trim().split(' ')

  if (run.exitCode !== 0 || got.length !== 6) {
    return false
  }
  if (tint === null) {
    await $.store.delete(key)
  } else {
    // A tab still showing our last tint (a chat that died) keeps the color saved before it.
    const was = got.slice(0, 3)
    await $.store.set(key, { own: kept && same(was, kept.ours) ? kept.own : was, ours: got.slice(3) })
  }

  return true
}

async function write($: EngineInterface, tint: string | null): Promise<void> {
  if (tint !== null && tint === painted) {
    return
  }
  try {
    const dev = await device($)

    if (dev === null) {
      return
    }
    if (!(await terminalApp($, dev, tint).catch(() => false))) {
      await $.process.run(['/bin/sh', '-c', WRITE_OSC, 'tint', dev, tint ?? 'reset'], { timeoutMs: 5000 })
    }
    painted = tint
  } catch (error) {
    $.ui.log(`tint: could not set the color: ${String(error)}`)
  }
}

/** One write at a time, in the order asked. `null` gives the terminal its own color back. */
function set($: EngineInterface, tint: string | null): Promise<unknown> {
  line = line.then(() => write($, tint))

  return line
}

async function isOff($: EngineInterface): Promise<boolean> {
  return (await $.store.get('off')) === true
}

async function paint($: EngineInterface): Promise<void> {
  if (!isLive || tokens === null) {
    return
  }
  if (!(await isOff($))) {
    await set($, TINTS[bandOf(tokens, marksFor(marks, window))])
  } else if (painted !== null) {
    // Turned off from another chat: give this tab its color back too.
    await set($, null)
  }
}

/** Reads Claude Code's own figures for the bars, and the chat size for the color. */
async function look($: EngineInterface): Promise<void> {
  try {
    const usage = await $.session.usage()
    const before = await read($, meterAtom)

    window = num(usage.context?.window) ?? window
    tokens = num(usage.context?.tokens) ?? tokens
    const next: TintMeter = {
      tokens,
      window,
      limits: (usage.rateLimits ?? []).flatMap(one => {
        const resetsAt = one.resetsAt === undefined ? NaN : Date.parse(one.resetsAt)

        return num(one.percentUsed) === null ? [] : [{ kind: one.kind, used: one.percentUsed, resetsAt: num(resetsAt) }]
      }),
      usd: num(usage.cost?.usd),
      hasUnknownPrice: usage.cost?.hasUnknownPrice === true,
    }
    if (JSON.stringify(next) !== JSON.stringify(before)) {
      await update($, meterAtom, () => next)
    }
  } catch {
    // A look that fails leaves the bars as they were.
  }
}

/** The token totals a chat had before, so a resumed one carries on. */
async function recall($: EngineInterface): Promise<void> {
  try {
    const all = ((await $.store.get('totals')) ?? {}) as Record<string, TintTotals>
    const had = all[await $.session.id()]

    if (had !== undefined && (await read($, totalsAtom)) === null) {
      await update($, totalsAtom, () => had)
    }
  } catch {
    // Without it the count starts again from this moment.
  }
}

export const register: Register = (on, options) => {
  marks = marksFrom(options)

  // Each finished turn says what it cost in tokens, subagents' turns too.
  on('turn.complete', async ($, e, next) => {
    const used = e.usage

    if (used !== undefined) {
      try {
        await update($, totalsAtom, had => ({
          input: (had?.input ?? 0) + used.input_tokens,
          output: (had?.output ?? 0) + used.output_tokens,
          cacheRead: (had?.cacheRead ?? 0) + used.cache_read_input_tokens,
          cacheWrite: (had?.cacheWrite ?? 0) + used.cache_creation_input_tokens,
        }))
        const id = await $.session.id()
        const { [id]: _, ...others } = ((await $.store.get('totals')) ?? {}) as Record<string, TintTotals>
        const all = Object.fromEntries([...Object.entries(others), [id, await read($, totalsAtom)]].slice(-KEPT_CHATS))
        await $.store.set('totals', all)
        await look($)
      } catch (error) {
        $.ui.log(`tint: could not count the turn: ${String(error)}`)
      }
    }

    return next(e)
  })

  // Under the person's own status line, never in place of it.
  on('ui.render', { component: 'StatusLine' }, async ($, e, next) => {
    const below = await next(e)
    const meter = await read($, meterAtom)

    if (e.surface !== 'terminal' || meter === null || (await read($, barsOffAtom))) {
      return below
    }

    return drawBars($.ui.resolve(e), below, meter, await read($, totalsAtom), marks, await $.clock.now(), e.props.columns, e.props.maxRows)
  }).catch(($, e, next) => next(e))

  on('session.start', async ($, e, next) => {
    // Only a person at a terminal: never a -p run, the desktop app or the editor.
    const isTerminal = e.isInteractive && e.surface === 'terminal'
    // The tab's color needs a Mac or Linux tty; the bars work anywhere.
    isLive = isTerminal && (await $.env.get('OS')) !== 'Windows_NT'
    if (isTerminal) {
      try {
        await $.command.register({ name: 'tint', description: 'Color and bars by chat size. /tint off|on, /tint bars off|on', immediate: true })
      } catch (error) {
        $.ui.log(`tint: /tint is not available: ${String(error)}`)
      }
      const isBarsOff = (await $.store.get('barsOff')) === true
      await update($, barsOffAtom, () => isBarsOff)
      await recall($)
      await look($)
      tokens ??= 0
      await paint($)
    }

    return next(e)
  })

  // A resumed chat says how big it was before its first reply.
  on('classic.SessionStart', async ($, e, next) => {
    const had = num(e.context_tokens)

    if (had !== null && (e.source === 'resume' || e.source === 'fork')) {
      tokens = had
      await recall($)
      await look($)
      await paint($)
    }

    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    // No figure (right after a compact) keeps the color until the next reply.
    await look($)
    tokens = num(e.context?.tokens) ?? tokens
    window = num(e.context?.window) ?? window
    await paint($)

    return next(e)
  })

  on('command.run', { command: 'tint' }, async ($, e) => {
    const word = String(e.args ?? '').trim().toLowerCase()

    if (word === 'bars off' || word === 'bars on') {
      const isBarsOff = word === 'bars off'
      await $.store.set('barsOff', isBarsOff)
      await update($, barsOffAtom, () => isBarsOff)

      return { text: isBarsOff ? 'Bars are off. /tint bars on brings them back.' : 'Bars are on.' }
    }
    if (word === 'off') {
      await $.store.set('off', true)
      await set($, null)

      return { text: 'Terminal color is off. /tint on brings it back.' }
    }
    if (word === 'on') {
      await $.store.set('off', false)
      painted = null
      await paint($)

      return { text: 'Terminal color is on.' }
    }

    return { text: `Terminal color is ${(await isOff($)) ? 'off' : 'on'}. Use /tint off, /tint on, /tint bars off or /tint bars on.` }
  })

  on('session.end', async ($, e, next) => {
    if (isLive && e.reason === 'clear') {
      // Same process, empty chat.
      tokens = 0
      await update($, totalsAtom, () => null)
      await update($, meterAtom, meter => (meter === null ? null : { ...meter, tokens: 0, usd: null }))
      await paint($)
    } else if (isLive && e.reason !== 'resume') {
      await set($, null)
    }

    return next(e)
  })
}
