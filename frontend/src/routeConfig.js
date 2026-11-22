import React, { lazy } from 'react'

/**
 * 路由注册表：路径 -> 页面标题 + 懒加载组件 + 所属分组。
 *
 * 该表是 Tab 工作台与菜单路由的单一数据源，所有需要在 Tab 中打开的模块
 * 都必须在此注册。动态路由使用 `:id` 形式的参数占位符。
 *
 * group 字段与 GROUP_DEFINITIONS 的 key 对应，不设置 group 的路由视为"独立"标签。
 */
export const routeRegistry = [
  { path: '/dashboard', title: '系统概览', group: 'dashboard-group', component: lazy(() => import('./pages/Dashboard')) },
  { path: '/equipment', title: '设备清单', component: lazy(() => import('./pages/equipment/EquipmentList')), group: 'equipment-group' },
  { path: '/equipment/:id', title: '设备详情', component: lazy(() => import('./pages/equipment/EquipmentDetail')), group: 'equipment-group' },
  { path: '/equipment-tree', title: '设备树浏览', component: lazy(() => import('./pages/equipment/EquipmentTreeView')), group: 'equipment-group' },
  { path: '/supplier', title: '合作单位', component: lazy(() => import('./pages/supplier/SupplierList')), group: 'supplier-group' },
  { path: '/supplier/:id', title: '合作单位详情', component: lazy(() => import('./pages/supplier/SupplierDetail')), group: 'supplier-group' },
  { path: '/contract', title: '合同管理', component: lazy(() => import('./pages/contract/ContractList')), group: 'contract-group' },
  { path: '/contract/:id', title: '合同详情', component: lazy(() => import('./pages/contract/ContractDetail')), group: 'contract-group' },
  { path: '/system/field-management', title: '字段管理', component: lazy(() => import('./pages/system/FieldManagement')), group: 'system-group' },
  { path: '/system/param-templates', title: '参数模板', component: lazy(() => import('./pages/system/ParamTemplateList')), group: 'system-group' },
  { path: '/system/device-category', title: '设备类型映射', component: lazy(() => import('./pages/DeviceCategoryManagement')), group: 'system-group' },
  { path: '/system/operation-logs', title: '操作日志', component: lazy(() => import('./pages/operation-log/OperationLogPage')), group: 'system-group' },
  { path: '/overhaul', title: '检修计划管理', component: lazy(() => import('./pages/overhaul/OverhaulPlanList')), group: 'maintenance-group' },
  { path: '/overhaul/:id', title: '检修计划详情', component: lazy(() => import('./pages/overhaul/OverhaulPlanDetail')), group: 'maintenance-group' },
  { path: '/notices', title: '施工通知单', component: lazy(() => import('./pages/overhaul/NoticePermitPage')), group: 'maintenance-group' },
  { path: '/spare-parts-overview', title: '备品备件总览', component: lazy(() => import('./pages/overhaul/SparePartsOverview')), group: 'maintenance-group' },
  { path: '/acceptance', title: '验收单管理', component: lazy(() => import('./pages/overhaul/AcceptanceList')), group: 'maintenance-group' },
  { path: '/emergency-repair', title: '抢修记录', component: lazy(() => import('./pages/emergency-repair/EmergencyRepairList')), group: 'maintenance-group' },
  { path: '/crane-usage', title: '吊车使用记录', component: lazy(() => import('./pages/crane-usage/CraneUsageList')), group: 'maintenance-group' },
  { path: '/crane-usage/cost-stats', title: '吊车费用统计', component: lazy(() => import('./pages/crane-usage/CraneUsageCostStats')), group: 'maintenance-group' },
  { path: '/spare-parts', title: '备件目录', component: lazy(() => import('./pages/spare-parts/SparePartsPage')), group: 'maintenance-group' },
  { path: '/generic-equipment', title: '通用设备库', component: lazy(() => import('./pages/generic-equipment/GenericEquipmentList')), group: 'equipment-group' },
  { path: '/inspection', title: '五大风机测厚台账', component: lazy(() => import('./pages/inspection/InspectionLedgerList')), group: 'inspection-group' },
  { path: '/inspection/chimney', title: '烟囱厚度检测', component: lazy(() => import('./pages/inspection/ChimneyThicknessList')), group: 'inspection-group' },
  { path: '/inspection/kiln-shell', title: '窑筒体测厚台账', component: lazy(() => import('./pages/inspection/KilnShellThicknessList')), group: 'inspection-group' },
  { path: '/inspection/config', title: '配置与看板', component: lazy(() => import('./pages/inspection/ConfigDashboard')), group: 'inspection-group' },
  { path: '/special-equipment/air-tank', title: '储气罐管理', component: lazy(() => import('./pages/special-equipment/AirTankList')), group: 'special-equipment-group' },
  { path: '/special-equipment/safety-valve', title: '安全阀管理', component: lazy(() => import('./pages/special-equipment/SafetyValveList')), group: 'special-equipment-group' },
  { path: '/special-equipment/pressure-gauge', title: '压力表管理', component: lazy(() => import('./pages/special-equipment/PressureGaugeList')), group: 'special-equipment-group' },
  { path: '/special-equipment/boiler', title: '锅炉台账', component: lazy(() => import('./pages/special-equipment/BoilerList')), group: 'special-equipment-group' },
  { path: '/special-equipment/boiler-external-inspection', title: '锅炉外部检验', component: lazy(() => import('./pages/special-equipment/BoilerExternalInspectionList')), group: 'special-equipment-group' },
  { path: '/special-equipment/boiler-internal-inspection', title: '锅炉内部检验', component: lazy(() => import('./pages/special-equipment/BoilerInternalInspectionList')), group: 'special-equipment-group' },
  { path: '/special-equipment/inspection-cycle-config', title: '定检周期配置', component: lazy(() => import('./pages/system/InspectionCycleConfigPage')), group: 'special-equipment-group' },
]

// ---- 预编译查找 Map ----
// 精确路径用 Map 实现 O(1) 查找，避免每次遍历数组
const exactRouteMap = new Map()
const paramRoutes = [] // 含参数的路由列表，用于 fallback 匹配

routeRegistry.forEach((route) => {
  if (route.path.includes(':')) {
    paramRoutes.push(route)
  } else {
    exactRouteMap.set(route.path, route)
  }
})

/**
 * 将路径与带参数的路由模式进行匹配，并提取参数。
 *
 * @param {string} path - 实际访问路径，例如 /equipment/123
 * @param {string} pattern - 路由模式，例如 /equipment/:id
 * @returns {{ params: Record<string, string> } | null} 匹配成功返回参数对象，否则返回 null
 */
export function matchPath(path, pattern) {
  const patternParts = pattern.split('/').filter(Boolean)
  const pathParts = path.split('/').filter(Boolean)

  if (patternParts.length !== pathParts.length) {
    return null
  }

  const params = {}
  for (let i = 0; i < patternParts.length; i++) {
    const part = patternParts[i]
    if (part.startsWith(':')) {
      params[part.slice(1)] = pathParts[i]
    } else if (part !== pathParts[i]) {
      return null
    }
  }

  return { params }
}

/**
 * 在注册表中查找与路径匹配的路由。
 *
 * 优先 Map 精确匹配（O(1)），再尝试参数化模式匹配（O(n)）。
 * 避免 /equipment 被 /equipment/:id 截获。
 *
 * @param {string} path - 当前路径
 * @returns {{path: string, title: string, component: React.ComponentType, params: Record<string, string>, group?: string} | null}
 */
export function findRoute(path) {
  // 第一步：Map 精确匹配 — O(1)
  const exact = exactRouteMap.get(path)
  if (exact) {
    return { ...exact, params: {} }
  }

  // 第二步：参数化匹配 — 只扫描含 :id 的路由
  for (const route of paramRoutes) {
    const matched = matchPath(path, route.path)
    if (matched) {
      return { ...route, params: matched.params }
    }
  }

  return null
}

/**
 * 通过路径获取所属分组 key。无分组时返回 null。
 *
 * @param {string} path - 当前路径
 * @returns {string | null}
 */
export function getGroupByPath(path) {
  const route = findRoute(path)
  return route?.group ?? null
}
