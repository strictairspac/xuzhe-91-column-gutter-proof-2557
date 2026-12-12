import type { Handoff, Item, Snapshot, State } from '../core/types'
import { evaluate } from './analysis'
import { scenarios } from './controls'
import { seedRecords } from './records'

function proofId(index: number) {
  return 'P-' + String(index).padStart(3, '0')
}

/**
 * 首次打开时的柜况：62 份已付印并签字的版样，另有今天两份尚未签字的试样。
 * 两份试样的试排时间一先一后，收入新样、需要腾位时从最早的一份开始撤。
 */
export function createSeedState(): State {
  const items: Item[] = structuredClone(seedRecords)
  const now = Date.now()
  const historical = evaluate(items, scenarios[0].values)
  const inputs = items.map(item => item.name + ' · ' + item.id)
  const runs: Snapshot[] = []
  const handoffs: Handoff[] = []

  // 今天的两份未签试样：活动大字单页发出得更早，双栏初排档随后复核。
  const samples = [
    { id: 'S-01', scenario: scenarios[0].name, values: scenarios[0].values, minutesAgo: 45 },
    { id: 'S-02', scenario: scenarios[2].name, values: scenarios[2].values, minutesAgo: 90 },
  ]
  for (const sample of samples) {
    runs.push({
      id: sample.id,
      at: new Date(now - sample.minutesAgo * 60_000).toISOString(),
      scenario: sample.scenario,
      parameters: { ...sample.values },
      inputs: [...inputs],
      result: evaluate(items, sample.values),
    })
  }

  // 62 份已付印版样，各自带当期的签字说明；最近一期排在最前。
  for (let issue = 1; issue <= 62; issue++) {
    const at = new Date(now - (issue + 1) * 86_400_000).toISOString()
    const id = proofId(issue)
    runs.push({
      id,
      at,
      scenario: '第 ' + issue + ' 期付印样',
      parameters: { ...scenarios[0].values },
      inputs: [...inputs],
      result: historical,
    })
    handoffs.push({
      runId: id,
      at,
      note: '第 ' + issue + ' 期付印说明：付印样已核，照此印刷。',
    })
  }

  return { items, runs, handoffs, role: 'operator' }
}
