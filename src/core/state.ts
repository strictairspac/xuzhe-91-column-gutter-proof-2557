import { fields } from '../domain/records'
import { controls } from '../domain/controls'
import { createSeedState } from '../domain/history'
import { readState, storageKey, writeState } from './storage'
import { evaluate } from '../domain/analysis'
import { validateFields } from './validation'
import { CABINET_CAPACITY, ORIGINAL_SAMPLES, isSigned } from './cabinet'
import type { Item, Parameters, Role, Snapshot, State } from './types'

type Transition = (state: State) => { state: State } | { error: string }
type Options = { withdrawUnsigned?: boolean; keep?: string[]; onWithdraw?: (scenario: string) => void }

function isOriginalSample(state: State, run: Snapshot) {
  return (ORIGINAL_SAMPLES as readonly string[]).includes(run.scenario)
}

/**
 * 撤出一份未签试样（最早试排者优先），返回新柜况。
 * 已签版样永远不动；两份原样至少留一份，保证明早还有一个借阅位。只剩不可撤的版样时返回错误。
 */
function withdrawOne(state: State, keep: string[] = []): State | string {
  const originals = state.runs.filter(run => isOriginalSample(state, run))
  const lastOriginal = originals.length === 1 ? originals[0].id : undefined
  const candidates = state.runs
    .filter(run => !keep.includes(run.id) && !isSigned(state, run.id) && run.id !== lastOriginal)
    .sort((a, b) => +new Date(a.at) - +new Date(b.at))
  if (!candidates.length) return '交接柜已满，且没有可撤出的未签试样。已签版样和最后一份原样不能撤出。'
  return { ...state, runs: state.runs.filter(run => run.id !== candidates[0].id) }
}

export function createWorkspace() {
  const stored = readState()
  let current: State = stored ?? createSeedState()
  if (!stored) writeState(current)
  const observers = new Set<() => void>()

  function adopt(next: State) {
    current = next
    for (const refresh of observers) refresh()
  }

  /**
   * 写入前再读一次柜况，把另一窗口在本次过渡期间刚签的版样与说明并进来。
   * 已签版样永远不会被容量上限挤掉；超出上限时只撤未签试样。
   */
  function mergeSignatures(next: State, keep: string[] = []): State {
    const latest = readState()
    if (!latest) return next
    const signedIds = new Set(latest.handoffs.map(handoff => handoff.runId))
    const missingHandoffs = latest.handoffs.filter(handoff => !next.handoffs.some(row => row.runId === handoff.runId))
    const missingRuns = latest.runs.filter(run => signedIds.has(run.id) && !next.runs.some(row => row.id === run.id))
    if (!missingHandoffs.length && !missingRuns.length) return next
    let merged: State = {
      ...next,
      runs: [...next.runs, ...missingRuns],
      handoffs: [...next.handoffs, ...missingHandoffs],
    }
    while (merged.runs.length > CABINET_CAPACITY) {
      const trimmed = withdrawOne(merged, keep)
      if (typeof trimmed === 'string') break
      merged = trimmed
    }
    return merged
  }

  function transact(transition: Transition, options: Options = {}): string {
    const base = readState() ?? current
    const outcome = transition(base)
    if ('error' in outcome) return outcome.error
    let next = mergeSignatures(outcome.state, options.keep)
    let failure = writeState(next)
    while (failure) {
      if (!options.withdrawUnsigned) return failure.message
      const trimmed = withdrawOne(next, options.keep)
      if (typeof trimmed === 'string') return failure.message
      const removed = next.runs.filter(run => !trimmed.runs.some(row => row.id === run.id))
      for (const run of removed) options.onWithdraw?.(run.scenario)
      next = trimmed
      failure = writeState(next)
    }
    // 写入成功后再把超出 64 份的未签试样撤到上限，毕竟柜里只收 64 份完整的版样。
    while (next.runs.length > CABINET_CAPACITY) {
      const trimmed = withdrawOne(next, options.keep)
      if (typeof trimmed === 'string') break
      const removed = next.runs.filter(run => !trimmed.runs.some(row => row.id === run.id))
      for (const run of removed) options.onWithdraw?.(run.scenario)
      next = trimmed
      const retry = writeState(next)
      if (retry) break
    }
    adopt(next)
    return ''
  }

  return {
    state: () => current,
    subscribe(refresh: () => void) {
      observers.add(refresh)
      return () => { observers.delete(refresh) }
    },
    /** 另一窗口写入后重新开柜。 */
    refresh() {
      const latest = readState()
      if (latest) adopt(latest)
    },
    role(role: Role) {
      return transact(state => ({ state: { ...state, role } }))
    },
    save(source: Item) {
      return transact(state => {
        if (state.role !== 'operator') return { error: '当前身份仅可查看原始记录。' }
        const item = { ...source, name: source.name.trim(), group: source.group.trim(), values: { ...source.values } }
        if (!item.name || !item.group) return { error: '请填写记录名称和分组。' }
        const error = validateFields(fields, item.values)
        if (error) return { error }
        if (!item.id) {
          return { state: { ...state, items: [...state.items, { ...item, id: crypto.randomUUID() }] } }
        }
        return { state: { ...state, items: state.items.map(existing => existing.id === item.id ? item : existing) } }
      })
    },
    remove(id: string) {
      return transact(state => {
        if (state.role !== 'operator') return { error: '当前身份仅可查看原始记录。' }
        return { state: { ...state, items: state.items.filter(item => item.id !== id) } }
      })
    },
    /** 试排一份版样并收入交接柜；成功时返回入柜的样张与被撤出的未签试样。 */
    run(parameters: Parameters, scenario: string, selected: string[]): { error?: string; snapshot?: Snapshot; withdrawn?: string[] } {
      const base = readState() ?? current
      if (base.role === 'reader') return { error: '访客仅可查看已有结论。' }
      const items = base.items.filter(item => selected.includes(item.id))
      if (!items.length) return { error: '请至少选择一条记录。' }
      const error = validateFields(controls, parameters)
      if (error) return { error }
      let snapshot: Snapshot
      try {
        snapshot = {
          id: crypto.randomUUID(),
          at: new Date().toISOString(),
          scenario,
          parameters: { ...parameters },
          inputs: items.map(item => item.name + ' · ' + item.id),
          result: evaluate(items, parameters),
        }
      } catch {
        return { error: '演算未完成，请检查当前输入和参数。' }
      }
      const withdrawn: string[] = []
      const failure = transact(state => {
        // 同一方案再次试排时替换上一份未签试样，避免柜内堆叠重复样张。
        const kept = state.runs.filter(run => !(run.scenario === scenario && !isSigned(state, run.id)))
        let runs = kept
        if (runs.length >= CABINET_CAPACITY) {
          const trimmed = withdrawOne({ ...state, runs })
          if (typeof trimmed === 'string') return { error: trimmed }
          withdrawn.push(...state.runs.filter(run => !trimmed.runs.some(row => row.id === run.id)).map(run => run.scenario))
          runs = trimmed.runs
        }
        return { state: { ...state, runs: [snapshot, ...runs] } }
      }, { withdrawUnsigned: true, keep: [snapshot.id], onWithdraw: scenario => withdrawn.push(scenario) })
      return failure ? { error: failure } : { snapshot, withdrawn }
    },
    sign(runId: string, note: string) {
      return transact(state => {
        if (state.role !== 'reviewer') return { error: '请切换到复核员后签发。' }
        if (!note.trim()) return { error: '请填写交接说明。' }
        if (!state.runs.some(run => run.id === runId)) return { error: '这份演算记录已经不存在。' }
        if (state.handoffs.some(handoff => handoff.runId === runId)) return { error: '这份记录已签发。' }
        const handoffs = [{ runId, at: new Date().toISOString(), note: note.trim() }, ...state.handoffs]
        return { state: { ...state, handoffs } }
      })
    },
  }
}

export const workspace = createWorkspace()

if (typeof window !== 'undefined') {
  // 另一个窗口签发或收样后，本窗口重新开柜时读到同一份柜况。
  window.addEventListener('storage', event => {
    if (event.key === null || event.key === storageKey) workspace.refresh()
  })
}
