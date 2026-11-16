import { useState, useCallback } from 'react'
import { calculate } from '../utils/settlementPeriodCalculator'

/**
 * 管理结算时段的前端状态
 *
 * @returns {{
 *   periods: Array<Object>,
 *   computing: boolean,
 *   warnings: Array<string>,
 *   compute: (sessions: Array<Object>) => Promise<{ periods: Array<Object>, warnings: Array<string> }>,
 *   clear: () => void
 * }}
 */
export default function useSettlementPeriods() {
  const [periods, setPeriods] = useState([])
  const [computing, setComputing] = useState(false)
  const [warnings, setWarnings] = useState([])

  const compute = useCallback((sessions) => {
    setComputing(true)
    return new Promise((resolve) => {
      // 使用 setTimeout 让 computing 状态有机会触发 UI loading
      setTimeout(() => {
        const { periods: computedPeriods, warnings: computedWarnings } = calculate(sessions)
        setPeriods(computedPeriods)
        setWarnings(computedWarnings)
        setComputing(false)
        resolve({ periods: computedPeriods, warnings: computedWarnings })
      }, 0)
    })
  }, [])

  const clear = useCallback(() => {
    setPeriods([])
    setWarnings([])
    setComputing(false)
  }, [])

  return {
    periods,
    computing,
    warnings,
    compute,
    clear,
  }
}
