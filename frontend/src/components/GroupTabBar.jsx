import React from 'react'
import { Badge, Dropdown } from 'antd'

/**
 * 分组标签栏组件 — Pill 胶囊风格。
 *
 * 在 Tab 工作台顶部渲染分组 pill 按钮行，支持：
 * - 点击展开/折叠分组；
 * - 右键菜单关闭全组；
 * - 数量徽标显示各组内标签数（选中/未选中颜色自适应）；
 * - 单组或无组时自动隐藏。
 *
 * @param {Object} props
 * @param {Array} props.groups - 分组列表
 * @param {string|null} props.expandedGroupKey - 当前展开的分组 key
 * @param {Function} props.onToggle - 切换分组展开/折叠回调
 * @param {Function} props.onCloseGroup - 关闭全组回调
 * @param {React.ReactNode} props.extra - 插入到组行右侧的额外内容（如"新建标签"按钮）
 */
export default function GroupTabBar({ groups, expandedGroupKey, onToggle, onCloseGroup, extra }) {
  // 单组或无组时自动隐藏
  if (!groups || groups.length <= 1) return null

  return (
    <div className="group-tab-bar">
      {groups.map((g) => {
        const isActive = expandedGroupKey === g.groupKey
        const color = g.definition.color

        // ---- Pill 内联样式 ----
        const pillStyle = {
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          borderRadius: '20px',
          padding: '3px 14px',
          fontSize: '12px',
          lineHeight: '20px',
          cursor: 'pointer',
          userSelect: 'none',
          whiteSpace: 'nowrap',
          transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
          background: isActive ? color : 'transparent',
          color: isActive ? '#fff' : '#595959',
          border: isActive ? '1px solid transparent' : '1px solid #e8e8e8',
          boxShadow: isActive ? '0 2px 6px rgba(0,0,0,0.12)' : 'none',
          fontWeight: isActive ? 500 : 400,
        }

        // Badge 样式：选中态白底+主题色文字，未选中态主题色底+白色文字
        const badgeStyle = {
          backgroundColor: isActive ? '#fff' : color,
          color: isActive ? color : '#fff',
          fontWeight: 500,
        }

        return (
          <Dropdown
            key={g.groupKey}
            menu={{
              items: [
                {
                  key: 'closeGroup',
                  label: '关闭全组',
                  onClick: () => onCloseGroup(g.groupKey),
                },
              ],
            }}
            trigger={['contextMenu']}
          >
            <div
              className={`group-tab-pill${isActive ? ' group-tab-pill--active' : ''}`}
              style={pillStyle}
              onClick={() => onToggle(g.groupKey)}
              onMouseEnter={(e) => {
                if (!isActive) {
                  e.currentTarget.style.background = '#f5f5f5'
                  e.currentTarget.style.borderColor = '#d9d9d9'
                }
              }}
              onMouseLeave={(e) => {
                if (!isActive) {
                  e.currentTarget.style.background = 'transparent'
                  e.currentTarget.style.borderColor = '#e8e8e8'
                }
              }}
            >
              <span>{g.definition.name}</span>
              {g.groupKey !== 'dashboard-group' && (
                <Badge
                  count={g.tabCount}
                  overflowCount={99}
                  size="small"
                  style={badgeStyle}
                />
              )}            </div>
          </Dropdown>
        )
      })}
      {/* 组行右侧扩展区（如"新建标签"按钮） */}
      {extra && <div className="group-tab-bar-extra">{extra}</div>}
    </div>
  )
}
