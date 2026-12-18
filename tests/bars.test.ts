// The bars: only reported figures, and the person's own status line stays.

import { expect, mock, test } from 'claude-code/testing'

const HOUR = 3_600_000

function world(on: any, usage: Record<string, unknown>) {
  const kept = new Map<string, unknown>()
  mock.env(on, {})
  mock.clock(on, { now: 0 })
  on('store.get', (_: any, e: any) => ({ value: kept.get(e.key) }))
  on('store.set', (_: any, e: any) => (kept.set(e.key, e.value), { value: { isSet: true, version: 1 } }))
  on('command.register', () => ({ value: { command: 'tint' } }))
  on('session.start', (_: any, e: any) => ({ cwd: e.cwd }))
  on('session.id', () => ({ value: 's' }))
  on('session.usage', () => ({ value: { startedAt: 0, ...usage } }))
  on('turn.complete', (_: any, e: any) => ({ text: e.answer }))
  on('process.run', () => ({ value: { exitCode: 0, stdout: 'ttys009', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))
  on('ui.render', ($: any, e: any) => {
    const { Text } = $.ui.resolve(e)
    return Text({ children: e.props.text ?? '' })
  })
  return kept
}

const context = { window: 1_000_000, tokens: 150_000 }
const plan = {
  context,
  cost: { usd: 1.234 },
  rateLimits: [
    { kind: 'five_hour', percentUsed: 18, resetsAt: new Date(2 * HOUR).toISOString() },
    { kind: 'seven_day', percentUsed: 41, resetsAt: new Date(80 * HOUR).toISOString() },
  ],
}
const line = (text: string | null, columns = 100) =>
  ({ plugin: 'tint', component: 'StatusLine', surface: 'terminal', props: { text, isManaged: false, isWorking: false, maxRows: 5, columns } }) as const
const begin = ($: any) => $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
const turn = ($: any, input: number, output: number) =>
  $.turn.complete({ answer: '', durationMs: 1, isAborted: false, turnId: 't', reason: 'completed', usage: { input_tokens: input, output_tokens: output, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, model: 'm' } })
const said = async ($: any, props = line('MY OWN LINE')) => {
  const ui = await $.ui.mount(props)
  const words = JSON.stringify(await ui.drawn())
  await ui.unmount()
  return words
}

test('a plan account: chat, 5h, week, tokens added up, dollars marked as API prices', async ($, on) => {
  world(on, plan)
  await begin($)
  await turn($, 1_000, 200)
  await turn($, 2_000, 300)
  const words = await said($)
  for (const part of ['MY OWN LINE', 'Chat ', '30% 150k', '5h ', '18%', 'Week ', '41%', '3.0k in, 500 out', '$1.23 at API prices (estimate)']) expect(words).toContain(part)
})

test('an API key: no limit bars, the dollars are this chat', async ($, on) => {
  world(on, { context, cost: { usd: 0.5 }, rateLimits: [] })
  await begin($)
  const words = await said($, line(null))
  expect(words).toContain('$0.50 this chat (estimate)')
  expect(words).not.toContain('5h')
  expect(words).not.toContain('Week')
  expect(words).not.toContain('Tokens:')
})

test('no cost reported: no dollars are made up', async ($, on) => {
  world(on, { context, rateLimits: [] })
  await begin($)
  await turn($, 10, 10)
  expect(await said($)).not.toContain('$')
})

test('/tint bars off leaves only your own line', async ($, on) => {
  world(on, plan)
  await begin($)
  await $.command.run({ command: 'tint', args: 'bars off' } as any)
  const words = await said($)
  expect(words).toContain('MY OWN LINE')
  expect(words).not.toContain('Chat ')
})
