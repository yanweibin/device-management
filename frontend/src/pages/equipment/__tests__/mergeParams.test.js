/**
 * mergeParams 函数单元测试
 * 验证参数模板增量合并逻辑的正确性
 */

// 从 ParamSection.jsx 中提取的 mergeParams 函数（纯函数，无外部依赖）
function mergeParams(existingParams, newParams) {
  const metadataKeys = [
    'unit', 'paramGroup', 'paramType', 'upperLimit', 'lowerLimit',
    'isCritical', 'designValue', 'enumFieldCode', 'templateId', 'sortOrder'
  ]
  const isMissing = (val) => val == null || val === ''

  let addedCount = 0
  let supplementedCount = 0
  let skippedCount = 0

  const result = existingParams.map(p => ({ ...p }))

  for (const newParam of newParams) {
    const existingIdx = result.findIndex(p => p.paramKey === newParam.paramKey)
    if (existingIdx === -1) {
      result.push(newParam)
      addedCount++
    } else {
      let supplemented = false
      for (const key of metadataKeys) {
        if (!isMissing(newParam[key]) && isMissing(result[existingIdx][key])) {
          result[existingIdx][key] = newParam[key]
          supplemented = true
        }
      }
      if (supplemented) {
        supplementedCount++
      } else {
        skippedCount++
      }
    }
  }

  return { merged: result, addedCount, supplementedCount, skippedCount }
}

// ─── 测试用例 ────────────────────────────────────────────────

function assert(condition, message) {
  if (!condition) throw new Error(`FAIL: ${message}`)
}

function assertEqual(actual, expected, message) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`FAIL: ${message}\n  Expected: ${JSON.stringify(expected)}\n  Actual:   ${JSON.stringify(actual)}`)
  }
}

let passed = 0
let failed = 0

function test(name, fn) {
  try {
    fn()
    passed++
    console.log(`  ✓ ${name}`)
  } catch (e) {
    failed++
    console.log(`  ✗ ${name}`)
    console.log(`    ${e.message}`)
  }
}

console.log('\n=== mergeParams 单元测试 ===\n')

// ─── 场景1：全新参数追加 ──────────────────────────────────────
test('场景1：全新参数追加', () => {
  const result = mergeParams(
    [],
    [{ paramKey: '额定功率', paramValue: '75', unit: 'kW' }]
  )
  assertEqual(result.addedCount, 1, 'addedCount should be 1')
  assertEqual(result.supplementedCount, 0, 'supplementedCount should be 0')
  assertEqual(result.skippedCount, 0, 'skippedCount should be 0')
  assertEqual(result.merged.length, 1, 'merged should have 1 param')
  assertEqual(result.merged[0].paramKey, '额定功率', 'paramKey should match')
  assertEqual(result.merged[0].paramValue, '75', 'paramValue should be 75')
  assertEqual(result.merged[0].unit, 'kW', 'unit should be kW')
})

// ─── 场景2：已有参数完全跳过 ──────────────────────────────────
test('场景2：已有参数完全跳过（paramValue不被覆盖）', () => {
  const result = mergeParams(
    [{ paramKey: '额定功率', paramValue: '90', unit: 'kW', paramGroup: '电气参数' }],
    [{ paramKey: '额定功率', paramValue: '75', unit: 'kW', paramGroup: '电气参数' }]
  )
  assertEqual(result.addedCount, 0, 'addedCount should be 0')
  assertEqual(result.supplementedCount, 0, 'supplementedCount should be 0')
  assertEqual(result.skippedCount, 1, 'skippedCount should be 1')
  assertEqual(result.merged[0].paramValue, '90', 'paramValue must stay 90, not overwritten to 75')
  assertEqual(result.merged[0].unit, 'kW', 'unit should remain kW')
})

// ─── 场景3：已有参数补充缺失元数据 ────────────────────────────
test('场景3：已有参数补充缺失元数据', () => {
  const result = mergeParams(
    [{ paramKey: '额定功率', paramValue: '90' }],
    [{ paramKey: '额定功率', paramValue: '75', unit: 'kW', paramGroup: '电气参数', upperLimit: 80 }]
  )
  assertEqual(result.addedCount, 0, 'addedCount should be 0')
  assertEqual(result.supplementedCount, 1, 'supplementedCount should be 1')
  assertEqual(result.skippedCount, 0, 'skippedCount should be 0')
  assertEqual(result.merged[0].paramValue, '90', 'paramValue must stay 90')
  assertEqual(result.merged[0].unit, 'kW', 'unit should be supplemented to kW')
  assertEqual(result.merged[0].paramGroup, '电气参数', 'paramGroup should be supplemented')
  assertEqual(result.merged[0].upperLimit, 80, 'upperLimit should be supplemented to 80')
})

// ─── 场景4：混合场景 ─────────────────────────────────────────
test('场景4：混合场景（新增+跳过）', () => {
  const result = mergeParams(
    [
      { paramKey: '额定功率', paramValue: '90', unit: 'kW' },
      { paramKey: '额定电压', paramValue: '380', unit: 'V' }
    ],
    [
      { paramKey: '额定功率', paramValue: '75', unit: 'kW' },
      { paramKey: '转速', paramValue: '1450', unit: 'r/min' }
    ]
  )
  assertEqual(result.addedCount, 1, 'addedCount should be 1 (转速)')
  assertEqual(result.skippedCount, 1, 'skippedCount should be 1 (额定功率完整)')
  assertEqual(result.merged.length, 3, 'merged should have 3 params')
  // paramValue 都保持原值
  const power = result.merged.find(p => p.paramKey === '额定功率')
  assertEqual(power.paramValue, '90', '额定功率 paramValue must stay 90')
  const voltage = result.merged.find(p => p.paramKey === '额定电压')
  assertEqual(voltage.paramValue, '380', '额定电压 paramValue must stay 380')
  const speed = result.merged.find(p => p.paramKey === '转速')
  assertEqual(speed.paramValue, '1450', '转速 paramValue should be 1450 from template')
})

// ─── 场景5：boolean类型不被误判为缺失 ─────────────────────────
test('场景5：boolean false 不被 isMissing 误判', () => {
  const result = mergeParams(
    [{ paramKey: '开关量', paramValue: false, paramType: 'boolean' }],
    [{ paramKey: '开关量', paramValue: true, paramType: 'boolean', unit: '' }]
  )
  // paramValue=false 不应被覆盖为 true（paramValue 不在 metadataKeys 中，本就不被覆盖）
  assertEqual(result.merged[0].paramValue, false, 'paramValue must stay false')
  // paramType='boolean' 已有值，不被覆盖
  assertEqual(result.merged[0].paramType, 'boolean', 'paramType must stay boolean')
  // unit='' 在模板中是空字符串(isMissing)，不会覆盖已有值
  assertEqual(result.skippedCount, 1, 'skippedCount should be 1 (no supplement needed)')
})

// ─── 场景6：sortOrder为0不被误判为缺失 ────────────────────────
test('场景6：sortOrder=0 不被 isMissing 误判', () => {
  const result = mergeParams(
    [{ paramKey: '参数A', paramValue: 'test', sortOrder: 0 }],
    [{ paramKey: '参数A', paramValue: '', sortOrder: 5 }]
  )
  // sortOrder=0 不等于 null/undefined/''，不应被覆盖
  assertEqual(result.merged[0].sortOrder, 0, 'sortOrder must stay 0, not overwritten to 5')
  assertEqual(result.skippedCount, 1, 'skippedCount should be 1')
})

// ─── 额外场景：isCritical=false 不被误判为缺失 ────────────────
test('额外场景：isCritical=false 不被 isMissing 误判', () => {
  const result = mergeParams(
    [{ paramKey: '参数B', paramValue: 'val', isCritical: false }],
    [{ paramKey: '参数B', paramValue: 'val', isCritical: true }]
  )
  // isCritical=false 是有效值，不应被覆盖
  assertEqual(result.merged[0].isCritical, false, 'isCritical must stay false')
  assertEqual(result.skippedCount, 1, 'skippedCount should be 1')
})

// ─── 额外场景：空已有参数列表 ─────────────────────────────────
test('额外场景：空已有参数列表，全量新增', () => {
  const templates = [
    { paramKey: '额定功率', paramValue: '75', unit: 'kW', paramGroup: '电气参数' },
    { paramKey: '额定电压', paramValue: '380', unit: 'V', paramGroup: '电气参数' },
    { paramKey: '转速', paramValue: '1450', unit: 'r/min', paramGroup: '机械参数' }
  ]
  const result = mergeParams([], templates)
  assertEqual(result.addedCount, 3, 'addedCount should be 3')
  assertEqual(result.merged.length, 3, 'merged should have 3 params')
})

// ─── 结果汇总 ────────────────────────────────────────────────
console.log(`\n=== 测试结果：${passed} 通过，${failed} 失败 ===\n`)
if (failed > 0) process.exit(1)
