/**
 * FieldOptionContext — 全局字段库缓存
 *
 * 启动时通过 getOptionsBatch 一次性加载所有字段选项，
 * 各页面通过 useFieldOptions() hook 消费，替代 36 处独立的 getOptionsByField 调用。
 *
 * 登录后才能访问字段库接口：未登录时不发起请求，登录后自动加载，退出登录时清空。
 *
 * 用法：
 *   const { getOptions, getTree, loading, refresh } = useFieldOptions()
 *   const catOpts = getOptions('equipment.category')  // → [{value, label}, ...]
 *   const locTree = getTree('equipment.process_location')  // → Cascader tree
 */

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react'
import { fieldOptionApi } from '../api'
import { useAuth } from './AuthContext'

const FieldOptionContext = createContext(null)

/** 启动时批量加载的所有字段编码 */
const FIELD_CODES = [
  'equipment.category',
  'equipment.status',
  'equipment.quantity_unit',
  'equipment.process_location',
  'equipment.part_type',
  'equipment.param_group',
  'equipment.param_type',
  'maintenance.workshop',
  'contract.type',
  'contract.completion_status',
  'special_equipment.tank_status',
  'special_equipment.attachment_status',
  'special_equipment.calibration_result',
  'special_equipment.category',
  'special_equipment.forklift_type',
  'special_equipment.boiler_type',
  'special_equipment.boiler_inspection_type',
]

/** 将 getOptionsBatch 返回的原始数据转为 Cascader 树 */
function buildCascaderTree(nodes) {
  if (!nodes || !Array.isArray(nodes) || nodes.length === 0) return []
  return nodes.map(n => ({
    label: n.label,
    value: n.value,
    children: n.children && n.children.length > 0 ? buildCascaderTree(n.children) : undefined,
  }))
}

export function FieldOptionProvider({ children }) {
  const { isAuthenticated } = useAuth()
  const [rawOptions, setRawOptions] = useState({})
  const [treeCache, setTreeCache] = useState({})
  const [loading, setLoading] = useState(false)

  const loadOptions = useCallback(async () => {
    try {
      setLoading(true)
      const res = await fieldOptionApi.getOptionsBatch(FIELD_CODES)
      // 兼容 res.data 或直接 res
      const data = res.data || res
      setRawOptions(data)

      // 预构建树形字段的 Cascader 格式
      const trees = {}
      if (data['equipment.process_location']) {
        trees['equipment.process_location'] = buildCascaderTree(data['equipment.process_location'])
      }
      setTreeCache(trees)
    } catch (err) {
      console.error('字段库批量加载失败:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!isAuthenticated) {
      setRawOptions({})
      setTreeCache({})
      setLoading(false)
      return
    }
    loadOptions()
  }, [isAuthenticated, loadOptions])

  /** 获取单个字段的选项列表（替代 getOptionsByField） */
  const getOptions = useCallback((fieldCode) => {
    return rawOptions[fieldCode] || []
  }, [rawOptions])

  /** 获取树形选项（替代 getOptionTree） */
  const getTree = useCallback((fieldCode) => {
    // 优先返回预构建的树
    if (treeCache[fieldCode]) {
      return treeCache[fieldCode]
    }
    // 降级：从 rawOptions 实时构建
    const raw = rawOptions[fieldCode]
    if (raw && Array.isArray(raw) && raw.length > 0) {
      return buildCascaderTree(raw)
    }
    return []
  }, [rawOptions, treeCache])

  /** 刷新缓存（字段库管理页修改后调用） */
  const refresh = useCallback(() => {
    return loadOptions()
  }, [loadOptions])

  return (
    <FieldOptionContext.Provider value={{ options: rawOptions, loading, getOptions, getTree, refresh }}>
      {children}
    </FieldOptionContext.Provider>
  )
}

/** 在任意 React 函数组件中获取字段选项缓存 */
export function useFieldOptions() {
  const ctx = useContext(FieldOptionContext)
  if (!ctx) throw new Error('useFieldOptions must be used within FieldOptionProvider')
  return ctx
}

export default FieldOptionContext
