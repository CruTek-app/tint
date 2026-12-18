import { expect, mock, test } from 'claude-code/testing'

import { bandOf, marksFor, marksFrom } from '../hooks/marks'

/** Stands for the computer: records every program run and answers like claude in a tab. */
function world(on: any, env: Record<string, string> = {}, size: number | null = 0, osa = 0, kept = new Map<string, unknown>()) {
  const runs: string[][] = []
  let shown = ['0', '0', '0']
  mock.env(on, env)
  // The store every chat shares; a test can change it as another chat would.
  on('store.get', (_: any, e: any) => ({ value: kept.get(e.key) }))
  on('store.set', (_: any, e: any) => (kept.set(e.key, e.value), { value: { isSet: true, version: 1 } }))
  on('store.delete', (_: any, e: any) => (kept.delete(e.key), { value: { isDeleted: true, version: 0 } }))
  on('command.register', () => ({ value: { command: 'tint' } }))
  on('session.start', (_: any, e: any) => ({ cwd: e.cwd }))
  on('session.end', (_: any, e: any) => ({ sessionId: e.sessionId }))
  on('session.measure', (_: any, e: any) => ({ changed: e.changed }))
  on('session.id', () => ({ value: 's' }))
  on('session.usage', () => ({ value: { startedAt: 0, rateLimits: [], context: size === null ? { window: 1e6 } : { window: 1e6, tokens: size } } }))
  on('process.run', (_: any, e: any) => {
    const argv: string[] = e.argv
    const answer = (stdout: string, exitCode = 0) => ({ value: { exitCode, stdout, stderr: '', isStdoutTruncated: false, isStderrTruncated: false } })
    if (argv[0] === '/usr/bin/osascript') {
      if (osa !== 0) return answer('', osa)
      const was = shown
      shown = argv.slice(4)
      runs.push(['osa', argv[3]!, ...shown])
      return answer([...was, ...shown].join(' '))
    }
    if (argv.length === 3) return answer('ttys009')
    runs.push(['osc', argv[4]!, argv[5]!])
    return answer('')
  })
  return runs
}

const start = { cwd: '/', surface: 'terminal', isInteractive: true } as const
const measure = ($: any, tokens: number) => $.session.measure({ context: { window: 1e6, tokens }, rateLimits: [], changed: [] })
const end = ($: any, reason: string) => $.session.end({ reason, sessionId: 's' })

test('the band edges are Tape\'s', () => {
  const marks = marksFrom({})
  expect([0, 299_999, 300_000, 400_000, 400_001].map(n => bandOf(n, marks))).toEqual(['green', 'green', 'yellow', 'yellow', 'red'])
  expect(bandOf(170_000, marksFor(marks, 200_000))).toBe('red')
})

test('green, yellow, red, one write per change, restored at exit', async ($, on) => {
  const runs = world(on)
  await $.session.start(start)
  for (const n of [10_000, 350_000, 360_000, 410_000]) await measure($, n)
  await end($, 'prompt_input_exit')
  expect(runs.map(r => r[2])).toEqual(['0a/22/11', '2c/23/00', '1a/07/07', 'reset'])
  expect(runs.every(r => r[1] === '/dev/ttys009')).toBe(true)
})

test('/clear goes back to green and does not restore', async ($, on) => {
  const runs = world(on, {}, 420_000)
  await $.session.start(start)
  await end($, 'clear')
  expect(runs.map(r => r[2])).toEqual(['1a/07/07', '0a/22/11'])
})

test('a -p run and the desktop app are left alone', async ($, on) => {
  const runs = world(on)
  await $.session.start({ cwd: '/', surface: null, isInteractive: false })
  await measure($, 400_000)
  await end($, 'other')
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  await measure($, 400_000)
  expect(runs).toEqual([])
})

test('Windows is left alone', async ($, on) => {
  const runs = world(on, { OS: 'Windows_NT' })
  await $.session.start(start)
  await measure($, 400_000)
  expect(runs).toEqual([])
})

test('/tint off restores and stays off, /tint on paints again', async ($, on) => {
  const runs = world(on)
  await $.session.start(start)
  await $.command.run({ command: 'tint', args: 'off' } as any)
  await measure($, 450_000)
  expect(runs.map(r => r[2])).toEqual(['0a/22/11', 'reset'])
  await $.command.run({ command: 'tint', args: 'on' } as any)
  expect(runs.map(r => r[2])).toEqual(['0a/22/11', 'reset', '1a/07/07'])
})

test("Terminal.app: the tab's own color comes back", async ($, on) => {
  const runs = world(on, { TERM_PROGRAM: 'Apple_Terminal' })
  await $.session.start(start)
  await measure($, 350_000)
  await end($, 'prompt_input_exit')
  expect(runs.map(r => r[0])).toEqual(['osa', 'osa', 'osa'])
  expect(runs.at(-1)!.slice(2)).toEqual(['0', '0', '0'])
})

test('Terminal.app: a refused script falls back to the escape code', async ($, on) => {
  const runs = world(on, { TERM_PROGRAM: 'Apple_Terminal' }, 0, 1)
  await $.session.start(start)
  await end($, 'other')
  expect(runs.map(r => [r[0], r[2]])).toEqual([['osc', '0a/22/11'], ['osc', 'reset']])
})

test('/tint off in another chat restores this one at its next reply', async ($, on) => {
  const kept = new Map<string, unknown>()
  const runs = world(on, {}, 0, 0, kept)
  await $.session.start(start)
  kept.set('off', true)
  await measure($, 20_000)
  expect(runs.map(r => r[2])).toEqual(['0a/22/11', 'reset'])
})
