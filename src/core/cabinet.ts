import type { Handoff, Result, Snapshot, State } from './types'

/** 交接柜最多收 64 份完整版样。 */
export const CABINET_CAPACITY = 64

/** 两只可外借的原始试样：印厂校栏宽的双栏初排档、阅览室征求意见的活动大字单页。 */
export const ORIGINAL_SAMPLES = ['双栏初排档', '活动大字单页'] as const
export const THREECOL = '三栏短版'

export type SlotStatus = 'signed' | 'available' | 'withdrawn'
export type CabinetSlot = { scenario: string; run?: Snapshot; handoff?: Handoff; status: SlotStatus }

export function handoffOf(state: State, runId: string) {
  return state.handoffs.find(handoff => handoff.runId === runId)
}

export function isSigned(state: State, runId: string) {
  return state.handoffs.some(handoff => handoff.runId === runId)
}

/** 按付印时间从早到晚排列，供撤除未签试样时取最早的一份。 */
export function unsignedRuns(state: State) {
  return state.runs
    .filter(run => !isSigned(state, run.id))
    .sort((a, b) => +new Date(a.at) - +new Date(b.at))
}

export function cabinet(state: State) {
  const signed = state.runs.filter(run => isSigned(state, run.id))
  const unsigned = state.runs.filter(run => !isSigned(state, run.id))
  return {
    capacity: CABINET_CAPACITY,
    used: state.runs.length,
    free: Math.max(0, CABINET_CAPACITY - state.runs.length),
    signed,
    unsigned,
  }
}

/**
 * 未排行数。新算的结论直接带 unplacedLines；旧柜况或外部导入的快照没有该字段时，
 * 从逐项发现的「未排 N 行」或指标里回读，保证重新开柜后仍显示同样的行数。
 */
export function unplacedLines(result: Result) {
  if (typeof result.unplacedLines === 'number') return result.unplacedLines
  const fromFindings = result.findings.reduce((sum, finding) => {
    const match = /未排\s*(\d+)\s*行/.exec(finding.detail)
    return sum + (match ? Number(match[1]) : 0)
  }, 0)
  if (fromFindings) return fromFindings
  const metric = result.metrics.find(row => row.label === '未排行数')
  const match = metric ? /(\d+)/.exec(metric.value) : null
  return match ? Number(match[1]) : 0
}

/**
 * 两只原样在柜内的状态：可借（未签）、已签付印但原样仍在、或已撤出需重新排样。
 * 三栏短版作为今天的试样单独列出。
 */
export function originalSlots(state: State): CabinetSlot[] {
  return ORIGINAL_SAMPLES.map(scenario => {
    const run = state.runs.find(row => row.scenario === scenario)
    if (!run) return { scenario, status: 'withdrawn' as const }
    const handoff = handoffOf(state, run.id)
    return { scenario, run, handoff, status: handoff ? 'signed' as const : 'available' as const }
  })
}

export function threeColumnRun(state: State) {
  return state.runs.find(run => run.scenario === THREECOL)
}
