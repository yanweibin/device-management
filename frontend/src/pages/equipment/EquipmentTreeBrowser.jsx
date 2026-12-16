import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Table, Button, Space, Tag, Input, Tooltip, Empty,
  Typography, Badge, Spin, message, Alert, Modal,
  Drawer, Select, Cascader, App
} from 'antd'
import {
  DownOutlined, RightOutlined,
  PlusOutlined, EyeOutlined, MinusOutlined,
  LoadingOutlined,
  TeamOutlined,
  FilterOutlined, SearchOutlined
} from '@ant-design/icons'
import { equipmentApi } from '../../api'
import { useFieldOptions } from '../../contexts/FieldOptionContext'
import { useAuth } from '../../contexts/AuthContext'
import SelectChildEquipmentModal from './SelectChildEquipmentModal'

const { Text } = Typography

// 层级颜色
const LEVEL_COLORS = ['blue', 'green', 'orange', 'purple', 'cyan', 'magenta', 'gold']
function getLevelColor(level) {
  if (!level || isNaN(level) || level < 1) return 'default'
  return LEVEL_COLORS[(level - 1) % LEVEL_COLORS.length]
}

// localStorage 持久化工具
function getStorageKey(equipmentId) {
  return `eq_tree_expand_${equipmentId}`
}
function loadSavedExpandedKeys(equipmentId) {
  try {
    const raw = localStorage.getItem(getStorageKey(equipmentId))
    return raw ? JSON.parse(raw) : []
  } catch { return [] }
}
function saveExpandedKeys(equipmentId, keys) {
  try { localStorage.setItem(getStorageKey(equipmentId), JSON.stringify(keys)) } catch { /* ignore */ }
}

// ─── 父设备链展示条（通用）───────────────────────────────────────────────
// 用于"有子设备"和"无子设备"两种场景，都在顶部常驻展示父链
// subtitle: 副标题文字；autoLoad: 是否进入即自动加载（有子设备时用）
function AncestorChainBar({ rootId, rootLevelDepth, subtitle, autoLoad = false }) {
  const navigate = useNavigate()
  const [ancestors, setAncestors] = useState([])
  const [loading, setLoading] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState(null)

  const loadAncestors = React.useCallback(async () => {
    if (loaded || loading) return
    setLoading(true)
    setError(null)
    try {
      const res = await equipmentApi.ancestors(rootId)
      const list = res.data || []
      // 按 levelDepth 升序排列（levelDepth=1 是顶级，最大值是直接父），确保从顶级→直接父显示
      const sorted = [...list].sort((a, b) => (a.levelDepth ?? 0) - (b.levelDepth ?? 0))
      setAncestors(sorted)
      setLoaded(true)
    } catch {
      setError('加载父设备链失败')
    } finally {
      setLoading(false)
    }
  }, [rootId, loaded, loading])

  // 自动加载（有子设备场景）
  useEffect(() => {
    if (autoLoad) loadAncestors()
  }, [autoLoad, loadAncestors])

  if (rootLevelDepth <= 1) return null  // 顶级设备无父链，不显示

  return (
    <div style={{
      border: '1px solid #e8e8e8', borderRadius: 8,
      padding: '10px 16px', background: '#fafafa', marginBottom: 12
    }}>
      <div style={{
        fontSize: 13, color: '#555', marginBottom: loaded && ancestors.length > 0 ? 10 : 0,
        display: 'flex', alignItems: 'center', gap: 8
      }}>
        <span style={{ fontWeight: 500 }}>所属父设备链</span>
        {subtitle && <span style={{ fontSize: 12, color: '#8c8c8c' }}>{subtitle}</span>}
      </div>

      {/* 未加载 + 非自动加载 → 显示按钮 */}
      {!loaded && !loading && !autoLoad && (
        <Button
          size="small"
          icon={<PlusOutlined />}
          style={{ color: '#52c41a', borderColor: '#52c41a', marginTop: 8 }}
          onClick={loadAncestors}
        >
          展开父设备链
        </Button>
      )}

      {loading && <Spin size="small" style={{ marginTop: 6 }} />}

      {error && <span style={{ color: '#ff4d4f', fontSize: 13, marginTop: 6, display: 'block' }}>{error}</span>}

      {loaded && ancestors.length === 0 && (
        <span style={{ color: '#8c8c8c', fontSize: 13 }}>该设备已是顶级设备，无父设备</span>
      )}

      {loaded && ancestors.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 0 }}>
          {ancestors.map((a, idx) => {
            const lv = a.levelDepth || (idx + 1)
            const color = LEVEL_COLORS[(lv - 1) % LEVEL_COLORS.length]
            return (
              <React.Fragment key={a.id}>
                <div style={{
                  display: 'inline-flex', alignItems: 'center', gap: 6,
                  background: '#f6ffed', border: '1px solid #b7eb8f',
                  borderRadius: 6, padding: '4px 10px',
                  cursor: 'pointer', transition: 'box-shadow 0.15s'
                }}
                  onClick={() => navigate(`/equipment/${a.id}`)}
                  onMouseEnter={e => e.currentTarget.style.boxShadow = '0 2px 6px rgba(82,196,26,0.25)'}
                  onMouseLeave={e => e.currentTarget.style.boxShadow = 'none'}
                >
                  <Tag color={color} style={{ fontSize: 11, padding: '0 5px', lineHeight: '18px', margin: 0 }}>
                    第{lv}级
                  </Tag>
                  <span style={{ fontWeight: 500, color: '#389e0d', fontSize: 13 }}>{a.code}</span>
                  {a.name && <span style={{ color: '#555', fontSize: 12 }}>{a.name}</span>}
                </div>
                <RightOutlined style={{ color: '#bfbfbf', fontSize: 10, margin: '0 4px' }} />
              </React.Fragment>
            )
          })}
          {/* 末尾：当前设备节点 */}
          <div style={{
            display: 'inline-flex', alignItems: 'center', gap: 6,
            background: '#e6f4ff', border: '1px solid #91caff',
            borderRadius: 6, padding: '4px 10px'
          }}>
            <Tag
              color={LEVEL_COLORS[(rootLevelDepth - 1) % LEVEL_COLORS.length]}
              style={{ fontSize: 11, padding: '0 5px', lineHeight: '18px', margin: 0 }}
            >
              第{rootLevelDepth}级
            </Tag>
            <span style={{ fontWeight: 500, color: '#1677ff', fontSize: 13 }}>当前设备</span>
          </div>
        </div>
      )}
    </div>
  )
}

// ─── 无子设备时：展示父设备链 ─────────────────────────────────────────────
function NoChildrenAncestorView({ rootId, rootLevelDepth }) {
  return (
    <div>
      <Empty
        image={Empty.PRESENTED_IMAGE_SIMPLE}
        description="暂无子设备"
        style={{ marginBottom: 16 }}
      />
      <AncestorChainBar
        rootId={rootId}
        rootLevelDepth={rootLevelDepth}
        subtitle="（该设备无子设备，可查看所属上级）"
        autoLoad={false}
      />
    </div>
  )
}

/**
 * 设备树浏览器
 *
 * Props:
 *   rootId          - 当前设备ID（作为根节点，展示其直接子设备列表）
 *   rootLevelDepth  - 当前设备在全局树中的层级（顶级=1），用于子设备层级计算
 *   onRefresh       - 新增/删除子设备后的刷新回调
 *
 * 列表行结构（displayRows）：
 *   每行有唯一 _rowKey，类型分三种：
 *   1. _type: 'child'    - 子设备行（flatList 展开的树节点）
 *   2. _type: 'ancestor' - 祖先行（某个子设备行的父链中展开的祖先节点）
 *
 * "+" / "-" 功能（行级父链展开）：
 *   - 每个"直接子设备"行（_flatLevel === 1）左侧有 +/- 按钮
 *   - 点击 "+"：加载该设备的全部祖先链，插入到该设备行上方
 *   - 点击 "-"：隐藏已展开的父链（数据缓存，不重复请求）
 *   - 仅当 rootLevelDepth > 1 时（非顶级设备）才显示 +/- 按钮
 *     因为 rootLevelDepth === 1 意味着直接子设备就是第2级，其父级就是当前根设备（已在页面展示），
 *     无需再展开父链
 *
 * ">" / "▼" 功能（子设备展开）：
 *   - 每行若有子设备（childCount > 0）则显示展开箭头
 *   - 点击展开/折叠该行的直接子设备
 *   - 两套功能互相独立，不干扰
 */
export default function EquipmentTreeBrowser({ rootId, rootLevelDepth = 1, onRefresh }) {
  const { hasPermission } = useAuth()
  const canCreate = hasPermission('equipment:create')
  const navigate = useNavigate()

  // ─── 子设备树状态 ──────────────────────────────────────────────────────────
  // treeData: { [nodeId]: { ...dto, children: [id,...], _loaded, _loading } }
  const [treeData, setTreeData] = useState({})
  // expandedKeys: 已展开子设备（">"按钮）的节点ID数组
  const [expandedKeys, setExpandedKeys] = useState([])
  const [rootChildren, setRootChildren] = useState([])   // 根的直接子设备ID列表
  const [rootLoading, setRootLoading] = useState(false)
  const [totalChildCount, setTotalChildCount] = useState(0)

  // ─── 搜索状态 ─────────────────────────────────────────────────────────────
  const [searchValue, setSearchValue] = useState('')
  // 高级搜索（与 EquipmentList 一致）
  const [keyword, setKeyword] = useState('')
  const [searchField, setSearchField] = useState('')
  const [processLocationValue, setProcessLocationValue] = useState(null)
  const [processLocationTree, setProcessLocationTree] = useState([])
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [advFilters, setAdvFilters] = useState({
    code: '', name: '', aliases: '', location: '',
    category: undefined, status: undefined, partType: undefined, manufacturerName: '', model: ''
  })
  const [appliedFilters, setAppliedFilters] = useState({})
  // 字段库选项
  const [categoryOptions, setCategoryOptions] = useState([])
  const [statusOptions, setStatusOptions] = useState([])
  const [partTypeOptions, setPartTypeOptions] = useState([])
  // 搜索结果模式
  const [searchResults, setSearchResults] = useState([])
  const [searchLoading, setSearchLoading] = useState(false)
  const [searchTotal, setSearchTotal] = useState(0)
  const [searchPage, setSearchPage] = useState(1)
  const searchPageSize = 20

  // ─── 模态框状态 ───────────────────────────────────────────────────────────
  const [modalVisible, setModalVisible] = useState(false)
  const [modalParent, setModalParent] = useState(null)

  const isInitialMount = useRef(true)

  // ─── 加载根的直接子设备 ───────────────────────────────────────────────────
  const loadRootChildren = useCallback(async () => {
    setRootLoading(true)
    try {
      const res = await equipmentApi.children(rootId)
      const list = res.data || []
      setRootChildren(list.map(c => c.id))
      setTotalChildCount(list.length)
      const newData = {}
      list.forEach(c => {
        newData[c.id] = { ...c, children: [], _loaded: false, _loading: false }
      })
      setTreeData(prev => ({ ...prev, ...newData }))
    } catch {
      message.error('加载子设备失败')
    } finally {
      setRootLoading(false)
    }
  }, [rootId])

  // ─── 初始化 ───────────────────────────────────────────────────────────────
  useEffect(() => {
    setTreeData({})
    setRootChildren([])
    setExpandedKeys(loadSavedExpandedKeys(rootId))
    setSearchValue('')
    isInitialMount.current = true
    loadRootChildren().then(() => { isInitialMount.current = false })
  }, [rootId, loadRootChildren])

  // ─── 持久化展开状态 ───────────────────────────────────────────────────────
  useEffect(() => {
    if (!isInitialMount.current) {
      saveExpandedKeys(rootId, expandedKeys)
    }
  }, [expandedKeys, rootId])

  // ─── 加载某节点的子设备 ───────────────────────────────────────────────────
  const loadChildren = useCallback(async (nodeId) => {
    setTreeData(prev => {
      if (prev[nodeId]?._loaded || prev[nodeId]?._loading) return prev
      return { ...prev, [nodeId]: { ...prev[nodeId], _loading: true } }
    })
    try {
      const res = await equipmentApi.children(nodeId)
      const list = res.data || []
      const childIds = list.map(c => c.id)
      const newData = {}
      list.forEach(c => {
        newData[c.id] = { ...c, children: [], _loaded: false, _loading: false }
      })
      setTreeData(prev => {
        const updated = { ...prev, ...newData }
        updated[nodeId] = { ...updated[nodeId], children: childIds, _loaded: true, _loading: false }
        return updated
      })
    } catch {
      setTreeData(prev => ({ ...prev, [nodeId]: { ...prev[nodeId], _loading: false } }))
      message.error('加载子设备失败')
    }
  }, [])

  // ─── 展开/折叠子设备（">"按钮）──────────────────────────────────────────
  const toggleExpand = useCallback((nodeId) => {
    const willExpand = !expandedKeys.includes(nodeId)
    setExpandedKeys(prev =>
      willExpand ? [...prev, nodeId] : prev.filter(k => k !== nodeId)
    )
    if (willExpand) {
      setTreeData(prev => {
        const node = prev[nodeId]
        if (node && !node._loaded && !node._loading) {
          loadChildren(nodeId)
        }
        return prev
      })
    }
  }, [expandedKeys, loadChildren])

  // ─── 添加子设备（直接打开从现有设备选择）──────────────────────────────
  const openAddModal = useCallback((record) => {
    setModalParent(record)
    setModalVisible(true)
  }, [])

  const handleAddSuccess = useCallback(() => {
    setModalVisible(false)
    setModalParent(null)
    setTreeData({})
    setRootChildren([])
    setExpandedKeys([])
    loadRootChildren()
    onRefresh?.()
  }, [loadRootChildren, onRefresh])

  // ─── 搜索高亮 + 自动展开（树形模式） ───────────────────────────────────
  // 带并发限制的批量加载：每批最多 5 个并发请求
  const handleSearch = useCallback((value) => {
    setKeyword(value)
    setSearchValue(value)
    if (!value.trim()) return
    const kw = value.trim().toLowerCase()
    const matched = new Set()
    Object.values(treeData).forEach(node => {
      if (node.code?.toLowerCase().includes(kw) || node.name?.toLowerCase().includes(kw)) {
        matched.add(node.id)
      }
    })
    if (matched.size > 0) {
      const newExpanded = new Set(expandedKeys)
      matched.forEach(id => {
        newExpanded.add(id)
      })
      setExpandedKeys([...newExpanded])

      // 分批并发加载：每批最多 5 个请求
      const toLoad = []
      matched.forEach(id => {
        const node = treeData[id]
        if (node && !node._loaded && !node._loading) {
          toLoad.push(id)
        }
      })
      const batchSize = 5
      const loadInBatches = async () => {
        for (let i = 0; i < toLoad.length; i += batchSize) {
          const batch = toLoad.slice(i, i + batchSize)
          await Promise.all(batch.map(id => loadChildren(id)))
        }
      }
      loadInBatches()
    }
  }, [treeData, expandedKeys, loadChildren])

  // ─── 判断是否有活跃筛选 ─────────────────────────────────────────────────
  const hasActiveFilters = keyword?.trim() || processLocationValue?.length > 0 ||
    Object.values(appliedFilters).some(v => v !== undefined && v !== '' && v !== null)

  // ─── 服务端搜索模式：调用 /equipment/page ──────────────────────────────
  const loadSearchResults = useCallback(async (pg = 1) => {
    setSearchLoading(true)
    try {
      const params = { page: pg, pageSize: searchPageSize, includeAllLevels: true }
      if (keyword?.trim()) {
        params.keyword = keyword.trim()
        if (searchField) params.searchField = searchField
      }
      if (processLocationValue?.length > 0) {
        params.processLocationFilter = processLocationValue.join('/')
      }
      if (appliedFilters.code) params.codeFilter = appliedFilters.code
      if (appliedFilters.name) params.nameFilter = appliedFilters.name
      if (appliedFilters.aliases) params.aliasesFilter = appliedFilters.aliases
      if (appliedFilters.location) params.locationFilter = appliedFilters.location
      if (appliedFilters.category) params.categoryFilter = appliedFilters.category
      if (appliedFilters.status !== undefined && appliedFilters.status !== '') {
        params.statusFilter = String(appliedFilters.status)
      }
      if (appliedFilters.partType !== undefined && appliedFilters.partType !== '') {
        params.partTypeFilter = String(appliedFilters.partType)
      }
      if (appliedFilters.manufacturerName) params.manufacturerNameFilter = appliedFilters.manufacturerName
      if (appliedFilters.model) params.modelFilter = appliedFilters.model
      const res = await equipmentApi.page(params)
      const pageData = res.data || {}
      setSearchResults(pageData.records || [])
      setSearchTotal(pageData.total || 0)
      setSearchPage(pageData.current || 1)
    } catch {
      message.error('搜索失败')
    } finally {
      setSearchLoading(false)
    }
  }, [keyword, searchField, processLocationValue, appliedFilters, searchPageSize])

  // ─── 筛选条件变化时自动搜索 ────────────────────────────────────────────
  const triggerSearch = useCallback(() => {
    setSearchPage(1)
    if (hasActiveFilters) {
      loadSearchResults(1)
    }
  }, [hasActiveFilters, loadSearchResults])

  // 注意：不能直接用 useEffect 依赖 hasActiveFilters（引用变化太频繁），手动触发
  const prevFilterKey = useRef('')
  useEffect(() => {
    const key = JSON.stringify({ keyword, searchField, appliedFilters, processLocationValue })
    if (key !== prevFilterKey.current) {
      prevFilterKey.current = key
      if (hasActiveFilters) loadSearchResults(1)
      else { setSearchResults([]); setSearchTotal(0) }
    }
  }, [keyword, searchField, appliedFilters, processLocationValue, hasActiveFilters, loadSearchResults])

  // ─── 高级筛选方法 ──────────────────────────────────────────────────────
  const applyAdvancedFilters = useCallback(() => {
    setAppliedFilters({ ...advFilters })
    setDrawerOpen(false)
  }, [advFilters])

  const clearAdvancedFilters = useCallback(() => {
    const empty = { code: '', name: '', aliases: '', location: '',
      category: undefined, status: undefined, partType: undefined, manufacturerName: '', model: '' }
    setAdvFilters(empty)
    setAppliedFilters({})
    setDrawerOpen(false)
  }, [])

  const handleOpenDrawer = useCallback(() => {
    setAdvFilters(prev => ({
      code: appliedFilters.code || prev.code || '',
      name: appliedFilters.name || prev.name || '',
      aliases: appliedFilters.aliases || prev.aliases || '',
      location: appliedFilters.location || prev.location || '',
      category: appliedFilters.category ?? prev.category ?? undefined,
      status: appliedFilters.status ?? prev.status ?? undefined,
      partType: appliedFilters.partType ?? prev.partType ?? undefined,
      manufacturerName: appliedFilters.manufacturerName || prev.manufacturerName || '',
      model: appliedFilters.model || prev.model || ''
    }))
    setDrawerOpen(true)
  }, [appliedFilters])

  const handleReset = useCallback(() => {
    setKeyword('')
    setSearchValue('')
    setSearchField('')
    setProcessLocationValue(null)
    setAppliedFilters({})
    setAdvFilters({ code: '', name: '', aliases: '', location: '',
      category: undefined, status: undefined, partType: undefined, manufacturerName: '', model: '' })
    setSearchResults([])
    setSearchTotal(0)
  }, [])

  const removeFilterTag = useCallback((tagKey) => {
    if (tagKey === 'processLocation') { setProcessLocationValue(null); return }
    setAppliedFilters(prev => {
      const next = { ...prev }
      delete next[tagKey]
      return next
    })
  }, [])

  // ─── 加载字段库选项 ────────────────────────────────────────────────────
  const { getOptions, getTree } = useFieldOptions()
  useEffect(() => {
    setCategoryOptions(getOptions('equipment.category'))
    setStatusOptions(getOptions('equipment.status'))
    setPartTypeOptions(getOptions('equipment.part_type'))
    setProcessLocationTree(getTree('equipment.process_location'))
  }, [getOptions, getTree])

  // ─── 高亮文字 ──────────────────────────────────────────────────────────
  const highlightText = useCallback((text) => {
    if (!searchValue.trim() || !text) return text || '-'
    const kw = searchValue.trim()
    const idx = text.toLowerCase().indexOf(kw.toLowerCase())
    if (idx === -1) return text
    return (
      <>
        {text.slice(0, idx)}
        <span style={{ background: '#fff566', padding: '0 2px', borderRadius: 2 }}>
          {text.slice(idx, idx + kw.length)}
        </span>
        {text.slice(idx + kw.length)}
      </>
    )
  }, [searchValue])

  // ─── 计算全局层级（用于"第X级"Tag显示）─────────────────────────────────
  // 对于子设备行：全局层级 = rootLevelDepth + _flatLevel
  //   _flatLevel=1（直接子设备）→ rootLevelDepth+1
  // 对于祖先行：使用后端返回的 levelDepth；若无则从 rootLevelDepth 推算
  const getActualLevel = useCallback((record) => {
    const safeRoot = (typeof rootLevelDepth === 'number' && !isNaN(rootLevelDepth) && rootLevelDepth >= 1)
      ? rootLevelDepth : 1

    if (record._type === 'ancestor') {
      // 优先用后端计算的 levelDepth
      if (record.levelDepth != null && !isNaN(record.levelDepth) && record.levelDepth >= 1) {
        return record.levelDepth
      }
      // 降级：从 ownerNodeId 对应的行级父链中推算
      const { _ownerNodeId, _ancestorIndex, _ancestorTotal } = record
      if (_ownerNodeId != null) {
        // 祖先链顺序：[顶级(idx=0), ..., 直接父(idx=total-1)]
        // 直接父的全局层级 = safeRoot（rootLevelDepth 就是当前根设备的层级）
        // 注意：在 rootLevelDepth > 1 的场景，rootId 本身是第 rootLevelDepth 级，
        //       rootId 的直接子设备是第 rootLevelDepth+1 级，其父级是 rootId，也就是 rootLevelDepth
        // 所以直接父（_ancestorIndex = _ancestorTotal - 1）的全局层级 = safeRoot
        return safeRoot - (_ancestorTotal - 1 - _ancestorIndex)
      }
      return 1
    }

    // 子设备行
    const flatLevel = record._flatLevel
    if (flatLevel == null || isNaN(flatLevel) || flatLevel < 1) return safeRoot + 1
    return safeRoot + flatLevel
  }, [rootLevelDepth])

  // ─── 构建展示行列表 ────────────────────────────────────────────────────
  // 遍历 flatList，对每个 _flatLevel===1 的行，若其父链已展开，则在其前方插入祖先行
  const flatList = useMemo(() => {
    const result = []
    const kw = searchValue.trim().toLowerCase()
    const walk = (ids, level) => {
      ids.forEach(id => {
        const node = treeData[id]
        if (!node) return
        const isMatch = !kw || node.code?.toLowerCase().includes(kw) || node.name?.toLowerCase().includes(kw)
        if (!isMatch && kw) return
        // 注意：剔除 children 字段，避免 Ant Design Table 识别后自动渲染内置展开图标
        const { children: _omit, ...nodeData } = node
        result.push({ ...nodeData, _flatLevel: level, _type: 'child' })
        if (expandedKeys.includes(id) && node._loaded) {
          walk(node.children, level + 1)
        }
      })
    }
    walk(rootChildren, 1)
    return result
  }, [treeData, rootChildren, expandedKeys, searchValue])

  // ─── 构建展示行列表 ────────────────────────────────────────────────────
  // 行级父链展开已移除，直接将 flatList 转换为带 _rowKey 的行
  const displayRows = useMemo(() => {
    return flatList.map(row => ({ ...row, _rowKey: `child_${row.id}` }))
  }, [flatList])

  // 计算每行的视觉缩进层级（= _flatLevel - 1）
  const getIndentLevel = useCallback((record) => {
    return (record._flatLevel ?? 1) - 1
  }, [])

  // ─── 列定义 ───────────────────────────────────────────────────────────
  const columns = useMemo(() => [
    {
      title: '设备编号',
      dataIndex: 'code',
      width: 260,
      render: (text, record) => {
        const indentLevel = getIndentLevel(record)
        const indentPx = indentLevel * 22

        return (
          <div style={{ display: 'flex', alignItems: 'center' }}>
            {/* 缩进 */}
            <span style={{ display: 'inline-block', width: indentPx, flexShrink: 0 }} />

            {/* "> / ▼" 展开子设备按钮 */}
            <span style={{
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
              width: 18, height: 18, flexShrink: 0,
              cursor: (record.childCount > 0) ? 'pointer' : 'default',
              color: record._type === 'ancestor'
                ? '#52c41a'
                : (record.childCount > 0 ? '#1677ff' : '#d9d9d9'),
              fontSize: 10
            }} onClick={() => {
              if (record.childCount > 0) toggleExpand(record.id)
            }}>
              {record.childCount > 0 ? (
                expandedKeys.includes(record.id) ? <DownOutlined /> : <RightOutlined />
              ) : (
                <span style={{
                  display: 'inline-block', width: 6, height: 6,
                  borderRadius: '50%', background: '#d9d9d9'
                }} />
              )}
            </span>

            {/* 连接线（非第一层行显示） */}
            {indentLevel > 0 && (
              <span style={{
                display: 'inline-block', width: 10, height: 1,
                background: record._type === 'ancestor' ? '#b7eb8f' : '#d9d9d9',
                marginRight: 4, flexShrink: 0
              }} />
            )}

            {/* 设备编号 */}
            <a
              onClick={() => navigate(`/equipment/${record.id}`)}
              style={{
                fontWeight: 500,
                color: record._type === 'ancestor' ? '#389e0d' : undefined,
                fontStyle: record._type === 'ancestor' ? 'italic' : undefined
              }}
            >
              {highlightText(text)}
            </a>

            {/* 祖先行标记 */}
            {record._type === 'ancestor' && (
              <Tag color="green" style={{ marginLeft: 6, fontSize: 10, padding: '0 4px', lineHeight: '16px' }}>
                上级
              </Tag>
            )}
          </div>
        )
      }
    },
    {
      title: '设备名称',
      dataIndex: 'name',
      width: 200,
      ellipsis: true,
      render: (text, record) => text
        ? <span style={{ color: record._type === 'ancestor' ? '#389e0d' : undefined }}>
            {highlightText(text)}
          </span>
        : <Text type="secondary">-</Text>
    },
    {
      title: '型号',
      dataIndex: 'model',
      width: 150,
      ellipsis: true,
      render: v => v || <Text type="secondary">-</Text>
    },
    {
      title: '件型',
      width: 80,
      render: (_, record) => {
        if (record._type === 'ancestor') return null
        const pt = String(record.partType ?? '')
        const option = partTypeOptions.find(o => String(o.value) === pt)
        const label = option ? option.label : (pt || '-')
        let color = 'default'
        if (pt === '0') color = 'blue'
        else if (pt === '1') color = 'red'
        else if (pt === '2') color = 'orange'
        else if (pt === '3') color = 'green'
        return <Tag color={color} style={{ fontSize: 10, padding: '0 4px', lineHeight: '16px' }}>{label}</Tag>
      }
    },
    {
      title: '来源',
      width: 100,
      render: (_, record) => {
        if (record._type === 'ancestor') return null
        const source = record.addSource
        if (source === 'equipment_list') {
          return <Tag style={{ fontSize: 10, padding: '0 4px', lineHeight: '16px' }}>设备清单</Tag>
        }
        return <Tag style={{ fontSize: 10, padding: '0 4px', lineHeight: '16px' }}>手动添加</Tag>
      }
    },
    {
      title: '层级',
      width: 80,
      render: (_, record) => {
        const lv = getActualLevel(record)
        return (
          <Tag color={getLevelColor(lv)} style={{ fontSize: 11, padding: '0 6px', lineHeight: '18px' }}>
            第{lv}级
          </Tag>
        )
      }
    },
    {
      title: '子设备',
      dataIndex: 'childCount',
      width: 70,
      align: 'center',
      render: v => v > 0
        ? <Badge count={v} color="#fa8c16" style={{ fontSize: 11 }} />
        : <Text type="secondary">-</Text>
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 70,
      render: v => <Tag color={v === 1 ? 'success' : 'default'}>{v === 1 ? '在用' : '停用'}</Tag>
    },
    {
      title: '操作',
      width: 100,
      fixed: 'right',
      render: (_, record) => (
        <Space size={4}>
          <Tooltip title="查看详情">
            <Button size="small" type="text" icon={<EyeOutlined />}
              onClick={() => navigate(`/equipment/${record.id}`)} />
          </Tooltip>
          {canCreate && record._type !== 'ancestor' && (
            <Tooltip title="添加子设备">
              <Button size="small" type="text" icon={<PlusOutlined />}
                onClick={() => openAddModal(record)} />
            </Tooltip>
          )}
        </Space>
      )
    }
  ], [
    getIndentLevel, expandedKeys,
    highlightText, getActualLevel,
    toggleExpand,
    navigate, openAddModal, partTypeOptions, canCreate
  ])

  // ─── 搜索结果表格列定义（精简版，无树特有功能） ────────────────────────
  const searchColumns = useMemo(() => [
    {
      title: '设备编号',
      dataIndex: 'code',
      width: 160,
      render: (text, record) => (
        <a onClick={() => navigate(`/equipment/${record.id}`)} style={{ fontWeight: 500 }}>{text}</a>
      )
    },
    {
      title: '设备名称',
      dataIndex: 'name',
      width: 200,
      ellipsis: true,
      render: v => v || <Text type="secondary">-</Text>
    },
    {
      title: '型号',
      dataIndex: 'model',
      width: 140,
      ellipsis: true,
      render: v => v || <Text type="secondary">-</Text>
    },
    {
      title: '类别',
      dataIndex: 'category',
      width: 90,
      render: v => {
        const opt = categoryOptions.find(o => o.value === v)
        return opt ? opt.label : (v || <Text type="secondary">-</Text>)
      }
    },
    {
      title: '件型',
      width: 80,
      render: (_, record) => {
        const pt = String(record.partType ?? '')
        const option = partTypeOptions.find(o => String(o.value) === pt)
        const label = option ? option.label : (pt || '-')
        let color = 'default'
        if (pt === '0') color = 'blue'
        else if (pt === '1') color = 'red'
        else if (pt === '2') color = 'orange'
        else if (pt === '3') color = 'green'
        return <Tag color={color} style={{ fontSize: 10, padding: '0 4px', lineHeight: '16px' }}>{label}</Tag>
      }
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 70,
      render: v => <Tag color={v === 1 ? 'success' : 'default'}>{v === 1 ? '在用' : '停用'}</Tag>
    },
    {
      title: '物理位置',
      dataIndex: 'location',
      width: 120,
      ellipsis: true,
      render: v => v || <Text type="secondary">-</Text>
    }
  ], [navigate, categoryOptions, partTypeOptions])

  if (rootLoading) return <Spin style={{ display: 'block', margin: '40px auto' }} />

  // ─── 无子设备时：显示父设备链查看区 ──────────────────────────────────────
  if (rootChildren.length === 0) {
    return <NoChildrenAncestorView rootId={rootId} rootLevelDepth={rootLevelDepth} />
  }

  return (
    <div>
      {/* 所属父设备链（非顶级设备时自动展示）*/}
      <AncestorChainBar
        rootId={rootId}
        rootLevelDepth={rootLevelDepth}
        autoLoad={true}
      />

      {/* 工具栏 */}
      <div style={{ marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <Select
          size="small"
          style={{ width: 85, marginLeft: 8 }}
          value={searchField || undefined}
          onChange={v => setSearchField(v)}
          placeholder="全部字段"
          options={[
            { value: '', label: '全部' },
            { value: 'code', label: '编号' },
            { value: 'name', label: '名称' },
            { value: 'aliases', label: '别名' },
            { value: 'model', label: '型号' },
            { value: 'partType', label: '件型' },
          ]}
        />
        <Input.Search
          placeholder="搜索设备"
          size="small"
          allowClear
          style={{ width: 200 }}
          value={keyword}
          onChange={e => setKeyword(e.target.value)}
          onSearch={v => { setKeyword(v); setSearchValue(v) }}
          onClear={() => { setKeyword(''); setSearchValue(''); setSearchResults([]); setSearchTotal(0) }}
        />
        <Cascader
          size="small"
          style={{ width: 160 }}
          placeholder="工艺位置"
          allowClear
          value={processLocationValue}
          onChange={setProcessLocationValue}
          options={processLocationTree}
          changeOnSelect
        />
        <Button
          size="small"
          icon={<FilterOutlined />}
          onClick={handleOpenDrawer}
          type={Object.keys(appliedFilters).length > 0 ? 'primary' : 'default'}
        >
          高级筛选
        </Button>
        <div style={{ flex: 1 }} />
        {!hasActiveFilters && (
          <Text type="secondary" style={{ fontSize: 12 }}>
            共 {totalChildCount} 个直接子设备
          </Text>
        )}
        {hasActiveFilters && (
          <Button size="small" onClick={handleReset}>清空全部</Button>
        )}
      </div>

      {/* 活跃筛选标签 */}
      {hasActiveFilters && (
        <div style={{ marginBottom: 8, display: 'flex', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
          {processLocationValue?.length > 0 && (
            <Tag closable onClose={() => setProcessLocationValue(null)}>工艺位置: {processLocationValue.join(' / ')}</Tag>
          )}
          {appliedFilters.code && <Tag closable onClose={() => removeFilterTag('code')}>编号: {appliedFilters.code}</Tag>}
          {appliedFilters.name && <Tag closable onClose={() => removeFilterTag('name')}>名称: {appliedFilters.name}</Tag>}
          {appliedFilters.aliases && <Tag closable onClose={() => removeFilterTag('aliases')}>别名: {appliedFilters.aliases}</Tag>}
          {appliedFilters.location && <Tag closable onClose={() => removeFilterTag('location')}>位置: {appliedFilters.location}</Tag>}
          {appliedFilters.category && (
            <Tag closable onClose={() => removeFilterTag('category')}>
              类别: {categoryOptions.find(o => o.value === appliedFilters.category)?.label || appliedFilters.category}
            </Tag>
          )}
          {appliedFilters.status !== undefined && appliedFilters.status !== '' && (
            <Tag closable onClose={() => removeFilterTag('status')}>
              状态: {statusOptions.find(o => String(o.value) === String(appliedFilters.status))?.label || appliedFilters.status}
            </Tag>
          )}
          {appliedFilters.partType !== undefined && appliedFilters.partType !== '' && (
            <Tag closable onClose={() => removeFilterTag('partType')}>
              件型: {partTypeOptions.find(o => String(o.value) === String(appliedFilters.partType))?.label || appliedFilters.partType}
            </Tag>
          )}
          {appliedFilters.manufacturerName && <Tag closable onClose={() => removeFilterTag('manufacturerName')}>厂家: {appliedFilters.manufacturerName}</Tag>}
          {appliedFilters.model && <Tag closable onClose={() => removeFilterTag('model')}>型号: {appliedFilters.model}</Tag>}
        </div>
      )}

      {/* 高级筛选抽屉 */}
      <Drawer
        title="高级筛选"
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        width={360}
        extra={
          <Space>
            <Button onClick={clearAdvancedFilters}>清空</Button>
            <Button type="primary" onClick={applyAdvancedFilters}>应用筛选</Button>
          </Space>
        }
      >
        <Space direction="vertical" size={16} style={{ width: '100%' }}>
          <div>
            <div style={{ marginBottom: 8, fontWeight: 500 }}>编号包含</div>
            <Input placeholder="输入设备编号" allowClear value={advFilters.code} onChange={e => setAdvFilters(prev => ({ ...prev, code: e.target.value }))} />
          </div>
          <div>
            <div style={{ marginBottom: 8, fontWeight: 500 }}>名称包含</div>
            <Input placeholder="输入设备名称" allowClear value={advFilters.name} onChange={e => setAdvFilters(prev => ({ ...prev, name: e.target.value }))} />
          </div>
          <div>
            <div style={{ marginBottom: 8, fontWeight: 500 }}>别名包含</div>
            <Input placeholder="输入设备别名" allowClear value={advFilters.aliases} onChange={e => setAdvFilters(prev => ({ ...prev, aliases: e.target.value }))} />
          </div>
          <div>
            <div style={{ marginBottom: 8, fontWeight: 500 }}>位置包含</div>
            <Input placeholder="输入物理位置" allowClear value={advFilters.location} onChange={e => setAdvFilters(prev => ({ ...prev, location: e.target.value }))} />
          </div>
          <div>
            <div style={{ marginBottom: 8, fontWeight: 500 }}>类别</div>
            <Select placeholder="选择设备类别" allowClear style={{ width: '100%' }} value={advFilters.category} onChange={v => setAdvFilters(prev => ({ ...prev, category: v }))} options={categoryOptions} />
          </div>
          <div>
            <div style={{ marginBottom: 8, fontWeight: 500 }}>状态</div>
            <Select placeholder="选择设备状态" allowClear style={{ width: '100%' }} value={advFilters.status} onChange={v => setAdvFilters(prev => ({ ...prev, status: v }))} options={statusOptions} />
          </div>
          <div>
            <div style={{ marginBottom: 8, fontWeight: 500 }}>件型</div>
            <Select placeholder="选择件型" allowClear style={{ width: '100%' }} value={advFilters.partType} onChange={v => setAdvFilters(prev => ({ ...prev, partType: v }))} options={partTypeOptions} />
          </div>
          <div>
            <div style={{ marginBottom: 8, fontWeight: 500 }}>制造厂家</div>
            <Input placeholder="输入厂家名称" allowClear value={advFilters.manufacturerName} onChange={e => setAdvFilters(prev => ({ ...prev, manufacturerName: e.target.value }))} />
          </div>
          <div>
            <div style={{ marginBottom: 8, fontWeight: 500 }}>设备型号</div>
            <Input placeholder="输入设备型号" allowClear value={advFilters.model} onChange={e => setAdvFilters(prev => ({ ...prev, model: e.target.value }))} />
          </div>
        </Space>
      </Drawer>

      {/* 无子设备且无筛选 → 使用说明 + 树形表格 */}
      {!hasActiveFilters && (
        <div style={{ marginBottom: 8, fontSize: 12, color: '#8c8c8c' }}>
          点击 <RightOutlined style={{ color: '#1677ff' }} /> 展开下级子设备
        </div>
      )}

      {/* 内容区：树形表格 或 搜索结果表格 */}
      {hasActiveFilters ? (
        <Table
          rowKey="id"
          columns={searchColumns}
          dataSource={searchResults}
          size="small"
          loading={searchLoading}
          pagination={searchTotal > searchPageSize ? {
            current: searchPage,
            pageSize: searchPageSize,
            total: searchTotal,
            size: 'small',
            showSizeChanger: false,
            onChange: (pg) => { setSearchPage(pg); loadSearchResults(pg) }
          } : false}
          scroll={{ x: 900 }}
          onRow={record => ({
            style: { cursor: 'pointer' },
            onClick: () => navigate(`/equipment/${record.id}`)
          })}
        />
      ) : (
        <Table
          rowKey="_rowKey"
          columns={columns}
          dataSource={displayRows}
          size="small"
          pagination={false}
          scroll={{ x: 900 }}
          rowClassName={(record) => {
            if (record._type === 'ancestor') return 'ancestor-row'
            const kw = searchValue.trim().toLowerCase()
            if (kw && (
              record.code?.toLowerCase().includes(kw) ||
              record.name?.toLowerCase().includes(kw)
            )) return 'search-match-row'
            return ''
          }}
          onRow={(record) => ({
            style: {
              background: record._type === 'ancestor'
                ? '#f6ffed'
                : (searchValue.trim() && (
                  record.code?.toLowerCase().includes(searchValue.trim().toLowerCase()) ||
                  record.name?.toLowerCase().includes(searchValue.trim().toLowerCase())
                ) ? '#fffbe6' : undefined)
            }
          })}
        />
      )}

      {/* 添加子设备模态框（从现有设备选择）*/}
      {modalVisible && (
        <SelectChildEquipmentModal
          visible={modalVisible}
          parentId={modalParent?.id}
          parentName={modalParent?.name || modalParent?.code}
          onSuccess={handleAddSuccess}
          onCancel={() => { setModalVisible(false); setModalParent(null) }}
        />
      )}
    </div>
  )
}
