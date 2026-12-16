import React, { useMemo, useCallback, useState } from 'react'
import { Tabs, Dropdown, Button, Spin } from 'antd'
import { PlusOutlined, CloseOutlined } from '@ant-design/icons'
import useTabWorkbench from '../hooks/useTabWorkbench'
import { routeRegistry, findRoute } from '../routeConfig'
import { getGroupDef } from '../config/groupDefinitions'
import { useAuth } from '../contexts/AuthContext'
import GroupTabBar from './GroupTabBar'
import TabContent from './TabContent'

/**
 * Tab 工作台组件 — Pill 胶囊风格。
 *
 * 双层渲染结构：
 * - 上层：GroupTabBar — 分组 pill 按钮行 + "新建标签"按钮；
 * - 下层：Ant Design Tabs — 显示当前可见标签页。
 *
 * 支持：
 * - 右键菜单（按分组/独立标签区分）；
 * - 分组组织的"新建标签"下拉菜单；
 * - 单标签简化模式（隐藏组行）；
 * - 空状态 Spin 占位。
 */
export default function TabWorkbench() {
  const { hasPermission } = useAuth()
  const {
    tabs,
    activeKey,
    activateTab,
    closeTab,
    closeOtherTabs,
    closeAllTabs,
    openTab,
    expandedGroupKey,
    groups,
    visibleTabs,
    toggleGroup,
    closeGroupTabs,
    closeOtherGroupTabs,
  } = useTabWorkbench()

  // "新建标签"按钮 hover 状态
  const [addBtnHovered, setAddBtnHovered] = useState(false)

  const handleTabChange = useCallback(
    (key) => {
      activateTab(key)
    },
    [activateTab]
  )

  const handleClose = useCallback(
    (e, key) => {
      e.stopPropagation()
      closeTab(key)
    },
    [closeTab]
  )

  // ---- "新建标签"下拉菜单：按分组组织，仅展示当前账号有权限访问的页面 ----
  const addMenuItems = useMemo(() => {
    // 过滤掉 :id 参数化路由与无权限路由，只保留可直接导航的具体路由
    const concreteRoutes = routeRegistry.filter(
      (r) => !r.path.includes(':') && hasPermission(r.permission)
    )
    const independentRoutes = concreteRoutes.filter((r) => !r.group)
    const groupedRoutes = {}

    concreteRoutes.forEach((r) => {
      if (r.group) {
        if (!groupedRoutes[r.group]) groupedRoutes[r.group] = []
        groupedRoutes[r.group].push(r)
      }
    })

    const items = []

    // 独立路由放在最前面
    independentRoutes.forEach((r) => {
      items.push({
        key: r.path,
        label: r.title,
        onClick: () => openTab(r.path),
      })
    })

    // 分组路由使用 type: 'group' 加视觉分隔
    const groupKeys = Object.keys(groupedRoutes)
    groupKeys.forEach((groupKey, idx) => {
      const def = getGroupDef(groupKey)
      const groupName = def?.name || groupKey

      // 在每个分组前添加分隔线
      if (idx === 0 && independentRoutes.length > 0) {
        items.push({ type: 'divider' })
      } else if (idx > 0) {
        items.push({ type: 'divider' })
      }

      // 分组标题
      items.push({
        type: 'group',
        label: groupName,
      })

      groupedRoutes[groupKey].forEach((r) => {
        items.push({
          key: r.path,
          label: r.title,
          onClick: () => openTab(r.path),
        })
      })
    })

    return items
  }, [openTab, hasPermission])

  // ---- 可见标签 → Tabs items ----
  const visibleTabItems = useMemo(() => {
    const result = []

    visibleTabs.forEach((tab) => {
      const route = findRoute(tab.path)

      // 构建右键菜单
      const groupKey = route?.group || null
      const isGrouped = !!groupKey
      const contextMenuItems = []

      // 关闭当前
      contextMenuItems.push({
        key: 'close',
        label: '关闭当前',
        onClick: () => closeTab(tab.key),
      })

      if (isGrouped) {
        // 分组标签右键菜单
        contextMenuItems.push({
          key: 'closeOtherInGroup',
          label: '关闭组内其他',
          onClick: () => closeOtherGroupTabs(tab.key),
        })
        contextMenuItems.push({
          key: 'closeGroup',
          label: '关闭全组',
          onClick: () => closeGroupTabs(groupKey),
        })
      } else {
        // 独立标签右键菜单
        contextMenuItems.push({
          key: 'closeOther',
          label: '关闭其他',
          onClick: () => closeOtherTabs(tab.key),
        })
      }

      contextMenuItems.push({
        key: 'closeAll',
        label: '关闭全部',
        onClick: closeAllTabs,
      })

      result.push({
        key: tab.key,
        label: (
          <span className="tab-workbench-label">
            <Dropdown
              menu={{ items: contextMenuItems }}
              trigger={['contextMenu']}
            >
              <span className="tab-title">{tab.title}</span>
            </Dropdown>
            {tabs.length > 1 && tab.key !== '/dashboard' && (
                <CloseOutlined
                  className="tab-close-icon"
                  onClick={(e) => handleClose(e, tab.key)}
                />
            )}
          </span>
        ),
        children: (
          <div className="tab-pane-content">
            <TabContent
              path={tab.path}
              pattern={tab.pattern}
              component={tab.component}
            />
          </div>
        ),
      })
    })

    return result
  }, [
    visibleTabs,
    tabs.length,
    closeTab,
    closeOtherTabs,
    closeAllTabs,
    closeGroupTabs,
    closeOtherGroupTabs,
    handleClose,
  ])

  // ---- "新建标签"按钮 — Pill 风格（组行内使用） ----
  const addBtnPill = (
    <Dropdown
      menu={{ items: addMenuItems }}
      placement="bottomRight"
      trigger={['click']}
    >
      <div
        className="group-tab-add-btn"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '4px',
          borderRadius: '20px',
          border: addBtnHovered ? '1px dashed #b3b3b3' : '1px dashed #d9d9d9',
          background: addBtnHovered ? '#f5f5f5' : 'transparent',
          padding: '3px 12px',
          fontSize: '12px',
          height: '26px',
          lineHeight: '20px',
          cursor: 'pointer',
          userSelect: 'none',
          whiteSpace: 'nowrap',
          color: '#595959',
          boxSizing: 'border-box',
          transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
        }}
        onMouseEnter={() => setAddBtnHovered(true)}
        onMouseLeave={() => setAddBtnHovered(false)}
      >
        <PlusOutlined style={{ fontSize: 11 }} />
        <span>新建标签</span>
      </div>
    </Dropdown>
  )

  // ---- "新建标签"按钮 — 标准风格（简化模式下 tabBarExtraContent 使用） ----
  const extraContent = (
    <Dropdown
      menu={{ items: addMenuItems }}
      placement="bottomRight"
      trigger={['click']}
    >
      <Button type="text" icon={<PlusOutlined />}>
        新建标签
      </Button>
    </Dropdown>
  )

  // 空状态
  if (tabs.length === 0) {
    return (
      <div className="tab-workbench-empty">
        <Spin size="large" />
      </div>
    )
  }

  // 单标签简化模式：visibleTabs <= 1 且 groups <= 1 时隐藏组行
  const isSimplified = visibleTabs.length <= 1 && groups.length <= 1

  // 容器类名
  const containerClass = [
    'tab-workbench',
    groups.length > 1 && !isSimplified ? 'tab-workbench--grouped' : '',
    isSimplified ? 'tab-workbench--simplified' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className={containerClass}>
      <GroupTabBar
        groups={groups}
        expandedGroupKey={expandedGroupKey}
        onToggle={toggleGroup}
        onCloseGroup={closeGroupTabs}
        extra={!isSimplified ? addBtnPill : null}
      />
      <Tabs
        type="card"
        activeKey={activeKey}
        onChange={handleTabChange}
        items={visibleTabItems}
        tabBarExtraContent={isSimplified ? extraContent : undefined}
        tabBarStyle={{ marginBottom: 0 }}
      />
    </div>
  )
}
