import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { findRoute } from '../routeConfig'
import { getGroupDef } from '../config/groupDefinitions'
import { useAuth } from '../contexts/AuthContext'

const STORAGE_KEY = 'tab_workbench_state'

/**
 * 从当前 tabs 派生出分组视图：独立标签列表 + 分组标签列表。
 *
 * 纯函数，不依赖组件状态，可在 useMemo 和回调中安全复用。
 *
 * @param {Array} tabs - 当前标签页列表
 * @returns {{ independent: Array, groups: Array<{groupKey: string, definition: Object, tabs: Array, tabCount: number}> }}
 */
function deriveGroups(tabs) {
  const independent = []
  const groupMap = new Map()

  for (const tab of tabs) {
    const route = findRoute(tab.path)
    const groupKey = route?.group
    if (!groupKey) {
      independent.push(tab)
    } else {
      if (!groupMap.has(groupKey)) groupMap.set(groupKey, [])
      groupMap.get(groupKey).push(tab)
    }
  }

  const groups = []
  for (const [groupKey, groupTabs] of groupMap.entries()) {
    const def = getGroupDef(groupKey)
    if (def) {
      groups.push({ groupKey, definition: def, tabs: groupTabs, tabCount: groupTabs.length })
    }
  }

  return { independent, groups }
}

/**
 * 根据 expandedGroupKey 计算当前应可见的标签页列表。
 *
 * 规则：
 * - 独立标签始终可见；
 * - 展开组的标签可见；
 * - expandedGroupKey 为 null 时：显示独立标签 + 第一个有标签的组；
 * - 无论如何，当前 activeKey 对应的标签必须可见（防止激活标签被隐藏）。
 *
 * @param {Array} tabs - 全部标签
 * @param {Array} groups - deriveGroups 返回的 groups
 * @param {string|null} expandedGroupKey - 当前展开的分组 key
 * @param {string} activeKey - 当前激活的标签 key
 * @returns {Array} 可见标签列表
 */
function computeVisibleTabs(tabs, groups, expandedGroupKey, activeKey) {
  const { independent } = deriveGroups(tabs)

  let visible = [...independent]

  if (expandedGroupKey !== null) {
    const expandedGroup = groups.find((g) => g.groupKey === expandedGroupKey)
    if (expandedGroup) {
      visible = [...visible, ...expandedGroup.tabs]
    }
  } else {
    // 默认展开第一个有标签的组
    const firstGroup = groups.find((g) => g.tabCount > 0)
    if (firstGroup) {
      visible = [...visible, ...firstGroup.tabs]
    }
  }

  // 保障激活标签始终可见（处理激活标签在未展开组中的边界情况）
  const activeTab = tabs.find((t) => t.key === activeKey)
  if (activeTab && !visible.find((v) => v.key === activeKey)) {
    visible.push(activeTab)
  }

  return visible
}

/**
 * 从 sessionStorage 恢复标签页列表和展开组状态。
 *
 * 兼容旧格式（无 expandedGroupKey 字段时默认 null）。
 *
 * @returns {{ tabs: Array, expandedGroupKey: string|null }}
 */
function restoreTabs(hasPermission) {
  try {
    const saved = sessionStorage.getItem(STORAGE_KEY)
    if (!saved) return { tabs: [], expandedGroupKey: null }
    const parsed = JSON.parse(saved)
    if (!Array.isArray(parsed.tabs)) return { tabs: [], expandedGroupKey: null }

    const tabs = parsed.tabs
      .map((tab) => {
        const route = findRoute(tab.path)
        if (!route) return null
        // 恢复标签时过滤掉当前账号无权限访问的页面
        if (hasPermission && !hasPermission(route.permission)) return null
        return {
          key: tab.path,
          path: tab.path,
          pattern: route.path,
          title: route.title,
          component: route.component,
        }
      })
      .filter(Boolean)

    return { tabs, expandedGroupKey: parsed.expandedGroupKey ?? null }
  } catch {
    return { tabs: [], expandedGroupKey: null }
  }
}

/**
 * 保存标签页状态到 sessionStorage（非阻塞，使用 requestIdleCallback 降级）。
 *
 * @param {Array} tabs - 当前标签页
 * @param {string} activeKey - 当前激活 key
 * @param {string|null} expandedGroupKey - 当前展开分组 key
 */
function persistTabs(tabs, activeKey, expandedGroupKey) {
  try {
    const storable = tabs.map((tab) => ({
      path: tab.path,
      title: tab.title,
    }))
    const data = JSON.stringify({ tabs: storable, activeKey, expandedGroupKey })
    sessionStorage.setItem(STORAGE_KEY, data)
  } catch {
    // sessionStorage 写入失败时静默忽略，不影响功能
  }
}

/**
 * Tab 工作台状态管理 Hook。
 *
 * 在原有 Tab 工作台基础上叠加"分组派生层"：
 * - 不改变 tabs 原子数据结构；
 * - 通过 deriveGroups() 纯函数从 tabs + routeConfig 动态计算分组视图；
 * - 组行 UI 通过 expandedGroupKey 控制展开/折叠。
 *
 * @param {Array} registry - 路由注册表
 * @returns {Object} Tab 工作台的操作对象
 */
export default function useTabWorkbench() {
  const location = useLocation()
  const navigate = useNavigate()
  const { hasPermission } = useAuth()
  const restoreDone = useRef(false)
  const skipAddPath = useRef(null)

  // 初始恢复：useRef 确保 restoreTabs 只执行一次，同时为两个 useState 提供初始值
  const initialRestore = useRef(restoreTabs(hasPermission))

  const [tabs, setTabs] = useState(initialRestore.current.tabs)
  const [activeKey, setActiveKey] = useState(location.pathname)
  const [expandedGroupKey, setExpandedGroupKey] = useState(
    initialRestore.current.expandedGroupKey
  )

  // ---- 派生数据 ----
  const derived = useMemo(() => deriveGroups(tabs), [tabs])
  const groups = derived.groups

  const visibleTabs = useMemo(
    () => computeVisibleTabs(tabs, groups, expandedGroupKey, activeKey),
    [tabs, groups, expandedGroupKey, activeKey]
  )

  /**
   * 激活指定 Tab 并同步 URL。
   */
  const activateTab = useCallback(
    (key) => {
      const tab = tabs.find((t) => t.key === key)
      if (!tab) return
      setActiveKey(key)
      navigate(tab.path)
    },
    [tabs, navigate]
  )

  /**
   * 通过导航打开/激活一个 Tab。
   */
  const openTab = useCallback(
    (path) => {
      navigate(path)
    },
    [navigate]
  )

  /**
   * 关闭指定 Tab。
   *
   * 若关闭的是当前激活 Tab，则自动激活左侧（或右侧）相邻 Tab；
   * 若已无 Tab，则回到系统概览。
   * 若关闭后当前展开组变空，自动折叠该组。
   */
  const closeTab = useCallback(
    (key) => {
      let targetPath = null
      let targetKey = null

      setTabs((prev) => {
        const index = prev.findIndex((t) => t.key === key)
        if (index === -1) return prev

        const next = prev.filter((t) => t.key !== key)
        if (activeKey !== key) return next

        const neighbor = next[index - 1] || next[index] || next[0]
        targetPath = neighbor ? neighbor.path : '/dashboard'
        targetKey = neighbor ? neighbor.key : '/dashboard'
        return next
      })

      if (targetPath) {
        skipAddPath.current = key
        setActiveKey(targetKey)
        navigate(targetPath)
      }
    },
    [activeKey, navigate]
  )

  /**
   * 仅保留指定 Tab，关闭其他所有 Tab。
   */
  const closeOtherTabs = useCallback(
    (key) => {
      setTabs((prev) => {
        const keep = prev.find((t) => t.key === key)
        if (!keep) return prev
        skipAddPath.current = location.pathname
        setActiveKey(key)
        navigate(keep.path)
        return [keep]
      })
    },
    [navigate]
  )

  /**
   * 关闭全部 Tab，跳转回系统概览，同时重置分组展开状态。
   */
  const closeAllTabs = useCallback(() => {
    skipAddPath.current = location.pathname
    setTabs([])
    setActiveKey('')
    setExpandedGroupKey(null)
    navigate('/dashboard')
  }, [navigate])

  /**
   * 切换分组展开/折叠。
   *
   * 点击同一个组 → 折叠（set null）；
   * 点击不同组 → 展开该组。
   */
  const toggleGroup = useCallback((groupKey) => {
    setExpandedGroupKey((prev) => (prev === groupKey ? null : groupKey))
  }, [])

  /**
   * 关闭指定分组内的全部标签。
   *
   * 自动折叠该组，若当前激活标签被移除则自动切换到最近可用标签或回退到 /dashboard。
   */
  const closeGroupTabs = useCallback(
    (groupKey) => {
      let nextPath = null

      setTabs((prev) => {
        const next = prev.filter((t) => {
          const route = findRoute(t.path)
          return route?.group !== groupKey
        })

        if (next.length < prev.length) {
          const activeStillExists = next.some((t) => t.key === activeKey)
          if (!activeStillExists) {
            const firstTab = next[0]
            if (firstTab) {
              nextPath = firstTab.path
              setActiveKey(firstTab.key)
            } else {
              nextPath = '/dashboard'
              setActiveKey('')
            }
          }
        }

        return next
      })

      setExpandedGroupKey((prev) => (prev === groupKey ? null : prev))

      if (nextPath) {
        skipAddPath.current = location.pathname
        navigate(nextPath)
      }
    },
    [activeKey, navigate]
  )

  /**
   * 关闭指定 Tab 所在分组内的其他标签（保留该 Tab 自身）。
   */
  const closeOtherGroupTabs = useCallback(
    (tabKey) => {
      setTabs((prev) => {
        const targetTab = prev.find((t) => t.key === tabKey)
        if (!targetTab) return prev

        const route = findRoute(targetTab.path)
        const groupKey = route?.group
        if (!groupKey) return prev

        return prev.filter((t) => {
          const r = findRoute(t.path)
          return r?.group !== groupKey || t.key === tabKey
        })
      })
    },
    []
  )

  // 安全网：展开组为空时自动折叠到有标签的组
  useEffect(() => {
    if (!expandedGroupKey) return
    const hasTabs = tabs.some((t) => {
      const r = findRoute(t.path)
      return r?.group === expandedGroupKey
    })
    if (!hasTabs) {
      const first = groups.find((g) => g.tabCount > 0)
      setExpandedGroupKey(first?.groupKey || null)
    }
  }, [tabs, groups, expandedGroupKey])

  /**
   * 监听 URL 变化，自动维护标签页列表与激活状态。
   *
   * 增强：新标签打开时若其所属组未展开 → 自动展开该组。
   * 未知路由会被重定向到 /dashboard。
   */
  useEffect(() => {
    const path = location.pathname
    const route = findRoute(path)

    // 关闭标签过程中，如果 location effect 仍运行在旧址，避免把已关闭标签重新加回 tabs
    if (skipAddPath.current && skipAddPath.current !== path) {
      skipAddPath.current = null
    }
    if (skipAddPath.current === path) {
      if (!route) {
        if (path !== '/dashboard') navigate('/dashboard', { replace: true })
        return
      }
      const activeRoute = findRoute(activeKey)
      setExpandedGroupKey(activeRoute?.group || null)
      return
    }

    if (!route) {
      if (path !== '/dashboard') {
        navigate('/dashboard', { replace: true })
      }
      return
    }

    // 新标签所属分组未展开 → 自动展开；同时确保空组不残留
    setExpandedGroupKey(route.group || null)

    // 若 activeKey 已与 path 一致，且 Tab 已存在，跳过 setTabs，只确保 activeKey 同步
    if (activeKey === path) {
      setTabs((prev) => {
        const exists = prev.find((t) => t.key === path)
        if (exists) return prev

        return [
          ...prev,
          {
            key: path,
            path,
            pattern: route.path,
            title: route.title,
            component: route.component,
          },
        ]
      })
      return
    }

    // 若当前激活标签与目标路径使用同一路由模式（如 /equipment/1→/equipment/2），复用当前标签
    if (activeKey) {
      const activeRoute = findRoute(activeKey)
      if (activeRoute && activeRoute.path === route.path) {
        let existingKey = null
        setTabs((prev) => {
          const exists = prev.find((t) => t.key === path)
          if (exists) {
            existingKey = path  // 目标路径已有标签，直接激活
            return prev
          }
          return prev.map((t) =>
            t.key === activeKey ? { ...t, key: path, path } : t
          )
        })
        if (existingKey) {
          setActiveKey(existingKey)
        } else {
          setActiveKey(path)
        }
        return
      }
    }

    setTabs((prev) => {
      const exists = prev.find((t) => t.key === path)
      if (exists) return prev
      return [
        ...prev,
        {
          key: path,
          path,
          pattern: route.path,
          title: route.title,
          component: route.component,
        },
      ]
    })
    setActiveKey(path)
  }, [location.pathname, activeKey, navigate])

  /**
   * 标签页或激活项变化时持久化到 sessionStorage（异步，不阻塞渲染）。
   */
  useEffect(() => {
    if (!restoreDone.current) return
    persistTabs(tabs, activeKey, expandedGroupKey)
  }, [tabs, activeKey, expandedGroupKey])

  // 初始化标记：第一个 persist effect 之后标记 restore 完成
  useEffect(() => {
    restoreDone.current = true
  }, [])

  return {
    tabs,
    activeKey,
    openTab,
    activateTab,
    closeTab,
    closeOtherTabs,
    closeAllTabs,
    expandedGroupKey,
    groups,
    visibleTabs,
    toggleGroup,
    closeGroupTabs,
    closeOtherGroupTabs,
  }
}
