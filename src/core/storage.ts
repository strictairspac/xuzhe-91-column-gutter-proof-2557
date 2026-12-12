import { meta } from './workspace'
import type { State } from './types'

export const storageKey = meta.slug + ':workspace:v1'

export type WriteFailure = { quota: boolean; message: string }

export function readState(): State | undefined {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
    if (!data || !Array.isArray(data.items) || !Array.isArray(data.runs) || !Array.isArray(data.handoffs)) return
    // 旧快照或外部导入的柜况可能没有身份字段，按录入员处理，不能因此丢掉整柜版样。
    if (!['operator', 'reviewer', 'reader'].includes(data.role)) data.role = 'operator'
    return data
  } catch {
    return undefined
  }
}

function isQuotaError(error: unknown) {
  if (typeof error !== 'object' || error === null) return false
  const { name, code } = error as { name?: string; code?: number }
  return name === 'QuotaExceededError'
    || name === 'NS_ERROR_DOM_QUOTA_REACHED'
    || code === 22
    || code === 1014
}

export function writeState(state: State): WriteFailure | undefined {
  try {
    localStorage.setItem(storageKey, JSON.stringify(state))
    return
  } catch (error) {
    // 配额不足时调用方可以撤出未签试样后重试；其他写入错误直接提示释放空间。
    return {
      quota: isQuotaError(error),
      message: '浏览器无法保存本次更改，请释放存储空间后重试，或先导出交接凭证。',
    }
  }
}
