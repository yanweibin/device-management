import React, { useState, useMemo, useEffect, useRef } from 'react'
import { Button, Space, Tag, Tooltip, Typography, Popconfirm } from 'antd'
import {
  CaretRightOutlined, CaretDownOutlined, PlusOutlined,
  EditOutlined, DeleteOutlined, ExclamationCircleOutlined
} from '@ant-design/icons'

const { Text } = Typography

// 层级颜色配置
const LEVEL_COLORS = ['#1890ff', '#52c41a', '#faad16', '#f5222d', '#722ed1', '#13c2c2', '#eb2f96']

/**
 * 解析 paramGroup 路径为层级数组
 * "电气参数>电机>定子"  →  ["电气参数", "电机", "定子"]
 * "电气参数"            →  ["电气参数"]
 */
const parseGroupPath = (paramGroup) => {
  if (!paramGroup) return ['其他']
  return paramGroup.split('>').map(s => s.trim()).filter(Boolean)
}

/**
 * 构建参数树
 * 返回 [{ type: 'group', key, label, standardCode, depth, children, count }, ...]
 */
const buildParamTree = (params, options = {}) => {
  const { groupByStandardCode = false } = options
  const rootChildren = []
  const groupMap = {} // pathString → groupNode

  for (const p of params) {
    const groupPath = parseGroupPath(p.paramGroup)
    const sc = p.standardCategoryCode || ''

    let parentList = rootChildren

    // 按标准类型建顶层节点
    let depthOffset = 0
    if (groupByStandardCode && sc) {
      depthOffset = 1
      const scKey = `sc-${sc}`
      if (!groupMap[scKey]) {
        const scNode = {
          type: 'group',
          key: scKey,
          label: sc,
          fullPath: sc,
          depth: 0,
          children: [],
          paramCount: 0,
          standardCodes: new Set(),
          isStandardCode: true,
        }
        groupMap[scKey] = scNode
        rootChildren.push(scNode)
      }
      parentList = groupMap[scKey].children
    } else if (groupByStandardCode) {
      // 无标准类型的参数归入「未分类」
      const fallbackKey = 'sc-__unclassified__'
      if (!groupMap[fallbackKey]) {
        const fallbackNode = {
          type: 'group', key: fallbackKey, label: '未分类', fullPath: '',
          depth: 0, children: [], paramCount: 0, standardCodes: new Set(),
          isStandardCode: true,
        }
        groupMap[fallbackKey] = fallbackNode
        rootChildren.push(fallbackNode)
      }
      parentList = groupMap[fallbackKey].children
    }

    // 逐级创建 group 节点
    for (let i = 0; i < groupPath.length; i++) {
      const pathKey = groupPath.slice(0, i + 1).join('>')
      if (!groupMap[pathKey]) {
        const groupNode = {
          type: 'group',
          key: `group-${pathKey}`,
          label: groupPath[i],
          fullPath: pathKey,
          depth: i + depthOffset,
          children: [],
          paramCount: 0,
          standardCodes: new Set(),
          standardCategoryCode: sc || undefined,
        }
        groupMap[pathKey] = groupNode
        parentList.push(groupNode)
      }
      const node = groupMap[pathKey]
      parentList = node.children
      // 补充标准编码（后遇到的参数可能带有编码）
      if (sc && !node.standardCategoryCode) node.standardCategoryCode = sc
      if (sc) node.standardCodes.add(sc)
    }

    // 创建参数叶子节点
    const paramNode = {
      type: 'param',
      key: `param-${p.id || p._index || Math.random()}`,
      label: p.paramKey,
      depth: groupPath.length,
      paramData: p,
    }
    parentList.push(paramNode)

    // 向上累加参数计数和标准编码
    for (let i = 0; i < groupPath.length; i++) {
      const pathKey = groupPath.slice(0, i + 1).join('>')
      const gn = groupMap[pathKey]
      if (gn) { gn.paramCount++; if (sc) gn.standardCodes.add(sc) }
    }
    // 标准类型节点也累加
    if (groupByStandardCode && sc) {
      const scKey = `sc-${sc}`
      const sn = groupMap[scKey]
      if (sn) sn.paramCount++
    }
  }

  // 排序：group 在前按路径排序，param 在后按 sortOrder 排序
  const sortChildren = (nodes) => {
    nodes.sort((a, b) => {
      if (a.type === 'group' && b.type === 'group') return a.fullPath.localeCompare(b.fullPath)
      if (a.type === 'group' && b.type === 'param') return -1
      if (a.type === 'param' && b.type === 'group') return 1
      // both params
      const soA = a.paramData?.sortOrder ?? 0
      const soB = b.paramData?.sortOrder ?? 0
      return soA - soB
    })
    for (const n of nodes) {
      if (n.children) sortChildren(n.children)
    }
  }
  sortChildren(rootChildren)

  // 递归去重（防止同 key 节点出现多次）
  const dedup = (nodes) => {
    const seen = new Set()
    const result = nodes.filter(n => { if (seen.has(n.key)) return false; seen.add(n.key); return true })
    for (const n of result) { if (n.children) n.children = dedup(n.children) }
    return result
  }
  return dedup(rootChildren)
}

/**
 * 获取分组节点显示的标准编码字符串
 */
const getGroupStandardCode = (node) => {
  if (node.standardCodes && node.standardCodes.size > 0) {
    const arr = [...node.standardCodes].sort()
    return arr.join(', ')
  }
  return null
}

/**
 * 递归树节点渲染（使用 React.memo 避免不必要的重渲染）
 */
const TreeNode = React.memo(function TreeNode({ node, depth, collapsedIds, onToggle, mode, onEdit, onDelete, onDeleteGroup, onAddParam, renderParamContent, parentStandardCode }) {
  const sc = node.isStandardCode ? node.label : parentStandardCode
  const isCollapsed = collapsedIds.has(node.key)
  const dotColor = LEVEL_COLORS[depth % LEVEL_COLORS.length]
  const indent = depth * 22

  if (node.type === 'group') {
    const hasChildren = node.children && node.children.length > 0
    const sc = getGroupStandardCode(node)

    return (
      <div>
        {/* 分组节点 */}
        <div
          style={{
            display: 'flex', alignItems: 'center', padding: '7px 8px',
            marginBottom: 1, borderRadius: 4, cursor: 'pointer',
            background: node.isStandardCode ? '#e6f7ff' : (isCollapsed ? '#fafafa' : '#f0f5ff'),
            border: node.isStandardCode ? '1px solid #91d5ff' : (isCollapsed ? '1px solid #f0f0f0' : '1px solid #d6e4ff'),
            fontWeight: node.isStandardCode ? 600 : 'normal',
            transition: 'all 0.15s',
            userSelect: 'none'
          }}
          onClick={() => hasChildren && onToggle(node.key)}
        >
          <div style={{ display: 'flex', alignItems: 'center', flex: 1, minWidth: 0, paddingLeft: indent }}>
            {/* 折叠图标 */}
            {hasChildren ? (
              <span style={{
                color: '#1890ff', fontSize: 12, marginRight: 6, flexShrink: 0,
                transition: 'transform 0.2s', width: 14, textAlign: 'center'
              }}>
                {isCollapsed ? <CaretRightOutlined /> : <CaretDownOutlined />}
              </span>
            ) : (
              <span style={{ width: 14, marginRight: 6, flexShrink: 0 }} />
            )}

            {/* 层级圆点 */}
            <span style={{
              width: 8, height: 8, borderRadius: '50%',
              backgroundColor: dotColor, marginRight: 8, flexShrink: 0
            }} />

            {/* 分组名称 */}
            <span style={{ fontWeight: 600, fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {node.label}
            </span>

            {/* 标准编码 */}
            {sc && (
              <Tag color="blue" style={{ marginLeft: 8, fontSize: 10, padding: '0 4px', lineHeight: '16px', flexShrink: 0 }}>
                {sc}
              </Tag>
            )}

            {/* 参数计数 */}
            <span style={{ color: '#999', fontSize: 12, marginLeft: 8, flexShrink: 0 }}>
              ({node.paramCount})
            </span>
          </div>

          {/* 操作按钮（manage 模式） */}
          {mode === 'manage' && onAddParam && (
            <Tooltip title={`向「${node.label}」添加参数`}>
              <Button type="text" size="small"
                icon={<PlusOutlined style={{ fontSize: 13 }} />}
                onClick={(e) => { e.stopPropagation(); onAddParam({ fullPath: node.fullPath, standardCode: node.isStandardCode ? node.label : sc, isStandardCode: node.isStandardCode }) }}
                style={{ color: '#1677ff', flexShrink: 0 }}
              />
            </Tooltip>
          )}
          {mode === 'manage' && onDeleteGroup && node.paramCount > 0 && (
            <Tooltip title={`删除「${node.label}」下 ${node.paramCount} 条参数`}>
              <Button type="text" size="small" danger
                icon={<DeleteOutlined style={{ fontSize: 13 }} />}
                onClick={(e) => { e.stopPropagation(); onDeleteGroup({ ...node, standardCategoryCode: node.isStandardCode ? node.label : parentStandardCode }) }}
              />
            </Tooltip>
          )}
        </div>

        {/* 子节点（非折叠时显示） */}
        {hasChildren && !isCollapsed && (
          <div>
            {node.children.map(child => (
              <TreeNode
                key={child.key}
                node={child}
                depth={child.depth}
                collapsedIds={collapsedIds}
                onToggle={onToggle}
                mode={mode}
                onEdit={onEdit}
                onDelete={onDelete}
                onDeleteGroup={onDeleteGroup}
                parentStandardCode={sc}
                onAddParam={onAddParam}
                renderParamContent={renderParamContent}
              />
            ))}
          </div>
        )}
      </div>
    )
  }

  // 参数叶子节点
  const p = node.paramData
  if (!p) return null

  return (
    <div
      style={{
        display: 'flex', alignItems: 'center', padding: '5px 8px',
        borderBottom: '1px solid #f5f5f5', minHeight: 36,
        transition: 'background 0.1s'
      }}
      onMouseEnter={(e) => { e.currentTarget.style.background = '#fafafa' }}
      onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent' }}
    >
      <div style={{ display: 'flex', alignItems: 'center', minWidth: 0, paddingLeft: indent, flexShrink: 0 }}>
        {/* 叶节点前缀 */}
        <span style={{
          fontFamily: 'monospace', fontSize: 11, color: '#ccc', marginRight: 4, flexShrink: 0, width: 14, textAlign: 'center'
        }}>
          {depth > 0 ? '├─' : '●'}
        </span>

        {/* 层级标识圆点 */}
        <span style={{
          width: 6, height: 6, borderRadius: '50%',
          backgroundColor: dotColor, marginRight: 8, flexShrink: 0
        }} />
      </div>

      {/* 参数内容区域（由外部自定义渲染） */}
      <div style={{ flex: 1, minWidth: 0 }}>
        {renderParamContent ? renderParamContent(p) : (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontWeight: 500, fontSize: 13 }}>{p.paramKey}</span>
            {p.standardCategoryCode && (
              <Tag style={{ fontSize: 10, padding: '0 4px', lineHeight: '16px', margin: 0 }}>{p.standardCategoryCode}</Tag>
            )}
            {p.isCritical && <Tag color="red" style={{ fontSize: 10, padding: '0 4px', lineHeight: '16px', margin: 0 }}>关键</Tag>}
            {p.unit && <span style={{ color: '#888', fontSize: 11 }}>{p.unit}</span>}
            {p.paramType && <span style={{ color: '#aaa', fontSize: 11 }}>[{p.paramType}]</span>}
          </div>
        )}
      </div>

      {/* 操作按钮（manage 模式） */}
      {mode === 'manage' && (
        <Space size={2} style={{ flexShrink: 0, marginLeft: 8 }}>
          {onEdit && (
            <Tooltip title="编辑">
              <Button type="text" size="small" icon={<EditOutlined style={{ fontSize: 13 }} />}
                onClick={() => onEdit(p)} />
            </Tooltip>
          )}
          {onDelete && (
            <Tooltip title="删除">
              <Button type="text" size="small" danger icon={<DeleteOutlined style={{ fontSize: 13 }} />}
                onClick={() => onDelete(p)} />
            </Tooltip>
          )}
        </Space>
      )}
    </div>
  )
})

/**
 * 参数树形视图组件
 *
 * @param {Array} params - 参数列表
 * @param {string} mode - 'view' (只读) | 'manage' (管理，含操作按钮)
 * @param {number} defaultExpandLevel - 默认展开层级，0=全部折叠，1=展开第一层，-1=全部展开
 * @param {Function} onEdit - 编辑回调 (paramData)
 * @param {Function} onDelete - 删除回调 (paramData)
 * @param {Function} onAddParam - 添加参数回调 (groupFullPath)
 * @param {Function} renderParamContent - 自定义参数节点内容渲染 (paramData) => JSX
 * @param {string} emptyText - 空状态文案
 */
export default function ParamTreeView({
  params = [],
  mode = 'view',
  defaultExpandLevel = 1,
  onEdit,
  onDelete,
  onDeleteGroup,
  onAddParam,
  renderParamContent,
  emptyText = '暂无参数',
  groupByStandardCode = false
}) {
  const tree = useMemo(() => buildParamTree(params, { groupByStandardCode }), [params, groupByStandardCode])

  // 存储 key
  const storageKey = `paramTree_collapsed`

  // 初始折叠状态（优先从 sessionStorage 恢复）
  const initCollapsed = useMemo(() => {
    try {
      const saved = sessionStorage.getItem(storageKey)
      if (saved) return new Set(JSON.parse(saved))
    } catch {}
    const ids = new Set()
    if (defaultExpandLevel === -1) return ids // 全部展开
    if (defaultExpandLevel === 0) {
      // 全部折叠（折叠所有有子节点的 group）
      const collect = (nodes) => {
        for (const n of nodes) {
          if (n.type === 'group' && n.children && n.children.length > 0) {
            ids.add(n.key)
          }
          if (n.children) collect(n.children)
        }
      }
      collect(tree)
      return ids
    }
    // 折叠超过 expandLevel 的层级
    const collect = (nodes) => {
      for (const n of nodes) {
        if (n.type === 'group' && n.children && n.children.length > 0 && n.depth >= defaultExpandLevel) {
          ids.add(n.key)
        }
        if (n.children) collect(n.children)
      }
    }
    collect(tree)
    return ids
  }, [tree, defaultExpandLevel])

  const [collapsedIds, setCollapsedIds] = useState(initCollapsed)

  // 当 params 变化时重置折叠状态（使用 useEffect 而非 render 中 setState）
  const prevParamsRef = useRef(params)
  useEffect(() => {
    if (prevParamsRef.current !== params) {
      prevParamsRef.current = params
      setCollapsedIds(initCollapsed)
    }
  }, [params, initCollapsed])

  const handleToggle = (key) => {
    setCollapsedIds(prev => {
      const next = new Set(prev)
      if (next.has(key)) { next.delete(key) } else { next.add(key) }
      try { sessionStorage.setItem(storageKey, JSON.stringify([...next])) } catch {}
      return next
    })
  }

  if (!params || params.length === 0) {
    return (
      <div style={{ padding: 40, textAlign: 'center', color: '#bbb' }}>
        {emptyText}
      </div>
    )
  }

  return (
    <div>
      {tree.map(node => (
        <TreeNode
          key={node.key}
          node={node}
          depth={node.depth}
          collapsedIds={collapsedIds}
          onToggle={handleToggle}
          mode={mode}
          onEdit={onEdit}
          onDelete={onDelete}
          onDeleteGroup={onDeleteGroup}
          parentStandardCode={null}
          onAddParam={onAddParam}
          renderParamContent={renderParamContent}
        />
      ))}
    </div>
  )
}
