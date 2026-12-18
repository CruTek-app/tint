// What the bars read. Every figure is one Claude Code reported.
export type TintMeter = {
  tokens: number | null
  window: number | null
  limits: { kind: string; used: number; resetsAt: number | null }[]
  usd: number | null
  hasUnknownPrice: boolean
}
export type TintTotals = { input: number; output: number; cacheRead: number; cacheWrite: number }

declare module 'claude-code' {
  interface PluginState {
    tint: { meter: TintMeter | null; totals: TintTotals | null; isBarsOff: boolean }
  }
}
