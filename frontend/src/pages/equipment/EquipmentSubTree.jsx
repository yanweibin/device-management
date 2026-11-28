import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import { Tree, Tag, Typography, Spin, Empty, Input } from 'antd'
import { SearchOutlined } from '@ant-design/icons'
import { useNavigate } from 'react-router-dom'
import { equipmentApi } from '../../api'

const { Text } = Typography

const LEVEL_COLORS = ['blue', 'green', 'orange', 'purple', 'cyan', 'magenta', 'gold']
function getLevelColor(level) {
  if (!level || isNaN(level) || level < 1) return 'default'
  return LEVEL_COLORS[(level - 1) % LEVEL_COLORS.length]
}

/** 收集所有节点的 key（用于全部展开） */
function collectKeys(treeData) {
  const keys = []
  const walk = (nodes) => {
    nodes.forEach(node => {
      keys.push(node.key)
      if (node.children?.length) walk(node.children)
    })
  }
  walk(treeData)
  return keys
}

/** 渲染节点标题 */
function renderNodeTitle(item, level, isCurrent = false) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 6, padding: '2px 0', flexWrap: 'wrap',
      ...(isCurrent ? { background: '#e6f4ff', paddingLeft: 6, borderRadius: 4 } : {}),
    }}>
      <Text strong style={{ fontSize: 13, color: isCurrent ? '#1677ff' : undefined }}>
        {item.name || item.code}
      </Text>
      {item.code && item.code !== item.name && (
        <Text type="secondary" style={{ fontSize: 11 }}>{item.code}</Text>
      )}
      {item.model && (
        <Tag style={{ fontSize: 10, padding: '0 4px', lineHeight: '16px', margin: 0 }}>{item.model}</Tag>
      )}
      {item.referenceRemark && (
        <Tag color="purple" style={{ fontSize: 10, padding: '0 4px', lineHeight: '16px', margin: 0 }}>
          备注：{item.referenceRemark}
        </Tag>
      )}
      {item.partType != null && (
        <Tag color={item.partType === 1 ? 'red' : item.partType === 2 ? 'orange' : 'green'}
          style={{ fontSize: 10, padding: '0 4px', lineHeight: '16px', margin: 0 }}>
          {item.partType === 1 ? '易损' : item.partType === 2 ? '关键' : '标准'}
        </Tag>
      )}
      <Tag color={getLevelColor(level)} style={{ fontSize: 10, padding: '0 4px', lineHeight: '16px', margin: 0 }}>
        L{level}
      </Tag>
      <Tag color={item.status === 1 ? 'success' : 'default'} style={{ fontSize: 10, padding: '0 4px', lineHeight: '16px', margin: 0 }}>
        {item.status === 1 ? '在用' : '停用'}
      </Tag>
    </div>
  )
}

export default function EquipmentSubTree({ rootId, currentDevice }) {
  const navigate = useNavigate()
  const rootKey = String(rootId)
  const [loading, setLoading] = useState(true)
  const [treeRootId, setTreeRootId] = useState(rootId)  // 树的实际根节点（可能为顶层祖先）
  const [allNodes, setAllNodes] = useState([])           // 扁平列表：祖先 + 当前 + 已加载的子孙
  const [loadedIds, setLoadedIds] = useState(new Set())  // 已加载子节点的节点ID集合
  const [loadingIds, setLoadingIds] = useState(new Set()) // 正在加载子节点的节点ID集合
  const [searchValue, setSearchValue] = useState('')
  const [expandedKeys, setExpandedKeys] = useState([])
  const [selectedKeys, setSelectedKeys] = useState([rootKey])

  // 使用 ref 存储 currentDevice，避免对象引用变化导致不必要的重复加载
  const currentDeviceRef = useRef(currentDevice)
  currentDeviceRef.current = currentDevice

  // 加载：取父链（祖先）+ 顶级父设备（树根）的直接子节点；更深层级懒加载展开
  useEffect(() => {
    let cancelled = false
    const load = async () => {
      setLoading(true)
      try {
        // 1. 获取父链（直接父 → 顶级祖先）
        const ancRes = await equipmentApi.ancestors(rootId)
        const ancestors = ancRes.data || []
        // 2. 确定树根：最顶层祖先（无祖先时即当前设备）
        const topAncestor = ancestors.length > 0 ? ancestors[ancestors.length - 1] : null
        const treeRoot = topAncestor ? topAncestor.id : rootId
        if (cancelled) return
        // 3. 加载树根（顶级父设备）的直接子节点 —— 展示顶级父设备的所有子节点
        const childRes = await equipmentApi.children(treeRoot)
        const directChildren = childRes.data || []
        if (cancelled) return
        // 4. 合并去重：祖先 + 当前设备 + 直接子节点
        const seen = new Set(ancestors.map(a => a.id))
        seen.add(rootId)
        const currentAsNode = { ...currentDeviceRef.current, id: rootId, _isCurrent: true }
        const childrenFiltered = directChildren.filter(d => !seen.has(d.id))
        setAllNodes([...ancestors, currentAsNode, ...childrenFiltered])
        setTreeRootId(treeRoot)
        // 标记树根的子节点已加载
        setLoadedIds(new Set([String(treeRoot)]))
        setLoadingIds(new Set())
      } catch {
        if (cancelled) return
        setAllNodes([])
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [rootId])  // currentDevice 通过 ref 访问

  // loadData：Tree 展开节点时按需懒加载子节点
  const loadData = useCallback(async (node) => {
    const nodeId = String(node.key)
    if (loadedIds.has(nodeId) || loadingIds.has(nodeId)) return

    setLoadingIds(prev => new Set([...prev, nodeId]))
    try {
      const res = await equipmentApi.children(nodeId)
      const children = res.data || []
      setAllNodes(prev => {
        // 去重：已存在的节点不重复添加
        const existing = new Set(prev.map(n => n.id))
        const newNodes = children.filter(c => !existing.has(c.id))
        return [...prev, ...newNodes]
      })
      setLoadedIds(prev => new Set([...prev, nodeId]))
    } catch {
      // 加载失败静默处理
    } finally {
      setLoadingIds(prev => {
        const next = new Set(prev)
        next.delete(nodeId)
        return next
      })
    }
  }, [loadedIds, loadingIds])

  // 构建树 — 从顶层祖先开始向下递归
  // 对于 childCount > 0 但尚未加载子节点的节点，设置 isLeaf=false 让 Tree 显示展开箭头
  const treeData = useMemo(() => {
    if (allNodes.length === 0) return []
    const byParent = new Map()
    allNodes.forEach(item => {
      const pid = item.parentId != null ? String(item.parentId) : '__root__'
      if (!byParent.has(pid)) byParent.set(pid, [])
      byParent.get(pid).push(item)
    })
    const build = (pid, level) => {
      const children = byParent.get(String(pid)) || []
      return children.map(item => {
        const isCurrent = String(item.id) === rootKey
        const itemId = String(item.id)
        const hasLoadedChildren = byParent.has(itemId)
        const mayHaveChildren = !hasLoadedChildren && (item.childCount > 0)
        return {
          key: itemId,
          title: renderNodeTitle(item, level, isCurrent),
          isLeaf: !hasLoadedChildren && !mayHaveChildren,
          _data: item,
          _isCurrent: isCurrent,
          children: hasLoadedChildren ? build(itemId, level + 1) : undefined,
        }
      })
    }
    // 找顶层祖先节点作为根
    const topNode = allNodes.find(n => String(n.id) === String(treeRootId))
    if (!topNode) {
      // 降级：直接从 __root__ 构建
      return build('__root__', 0)
    }
    const isCurrent = String(treeRootId) === rootKey
    const topId = String(treeRootId)
    const hasTopChildren = byParent.has(topId)
    const topMayHaveChildren = !hasTopChildren && (topNode.childCount > 0)
    return [{
      key: topId,
      title: renderNodeTitle(topNode, 0, isCurrent),
      isLeaf: !hasTopChildren && !topMayHaveChildren,
      _data: topNode,
      _isCurrent: isCurrent,
      children: hasTopChildren ? build(topId, 1) : undefined,
    }]
  }, [allNodes, treeRootId, rootKey])

  // 仅展开已加载了子节点的层级（不再全部展开）
  useEffect(() => {
    const keys = []
    const walk = (nodes) => {
      nodes.forEach(node => {
        if (node.children?.length) {
          keys.push(node.key)
          walk(node.children)
        }
      })
    }
    walk(treeData)
    setExpandedKeys(keys)
  }, [treeData])

  // 搜索过滤（仅在已加载节点中过滤）
  const filteredTree = useMemo(() => {
    if (!searchValue.trim()) return treeData
    const kw = searchValue.trim().toLowerCase()
    const filter = (nodes) => {
      return nodes.reduce((acc, node) => {
        const name = (node._data?.name || '').toLowerCase()
        const code = (node._data?.code || '').toLowerCase()
        const match = name.includes(kw) || code.includes(kw) || node._isRoot
        const filteredChildren = node.children ? filter(node.children) : []
        if (match || filteredChildren.length > 0) {
          acc.push({ ...node, children: filteredChildren })
        }
        return acc
      }, [])
    }
    return filter(treeData)
  }, [treeData, searchValue])

  // 展开的 keys 随过滤结果同步
  const visibleExpandedKeys = useMemo(() => {
    if (!searchValue.trim()) return expandedKeys
    return collectKeys(filteredTree)
  }, [filteredTree, expandedKeys, searchValue])

  // 点击节点跳转
  const onSelect = useCallback((keys) => {
    if (keys.length === 0) return
    const key = String(keys[0])
    if (key === rootKey) return // 当前设备不跳转
    setSelectedKeys([key])
    navigate(`/equipment/${key}?tab=children`)
  }, [navigate, rootKey])

  if (loading) {
    return <Spin tip="加载设备树..."><div style={{ height: 60 }} /></Spin>
  }

  // 空态判断：树根（当前设备或顶层祖先）没有任何子节点时视为空
  const isEmpty = filteredTree.length === 0 || !filteredTree[0]?.children?.length

  return (
    <div>
      <Input
        prefix={<SearchOutlined style={{ color: '#bfbfbf' }} />}
        placeholder="搜索设备名称或编号..."
        allowClear
        size="small"
        style={{ marginBottom: 12, width: '100%' }}
        value={searchValue}
        onChange={e => setSearchValue(e.target.value)}
      />
      {isEmpty ? (
        <Empty description="暂无子设备" style={{ padding: 20 }} />
      ) : (
        <Tree
          showLine={{ showLeafIcon: false }}
          blockNode
          treeData={filteredTree}
          expandedKeys={visibleExpandedKeys}
          onExpand={setExpandedKeys}
          selectedKeys={selectedKeys}
          onSelect={onSelect}
          loadData={loadData}
          titleRender={(node) => node.title}
          style={{ fontSize: 13 }}
          height={500}
        />
      )}
    </div>
  )
}
