import React, { useEffect, useState, useRef } from 'react'
import {
  Table, Button, Space, Tag, Input, Select, Tooltip, Modal,
  App, Typography, Breadcrumb, Image, Cascader, Drawer, TreeSelect
} from 'antd'
import {
  PlusOutlined, EditOutlined, DeleteOutlined,
  EyeOutlined, PlusCircleOutlined, HomeOutlined, RightOutlined,
  FolderOpenOutlined, FolderOutlined, PictureOutlined,
  SearchOutlined, FilterOutlined, SwapOutlined, DownloadOutlined
} from '@ant-design/icons'
import { useNavigate } from 'react-router-dom'
import { equipmentApi } from '../../api'
import { equipmentArchiveApi, archiveFolderApi } from '../../api/archiveFolder'
import { useFieldOptions } from '../../contexts/FieldOptionContext'
import { useAuth } from '../../contexts/AuthContext'
import EquipmentForm from './EquipmentForm'
import EquipmentSubTree from './EquipmentSubTree'

const { Text } = Typography

export default function EquipmentList() {
  const { message } = App.useApp()
  const navigate = useNavigate()
  const { hasPermission } = useAuth()
  const canCreate = hasPermission('equipment:create')
  const canUpdate = hasPermission('equipment:update')
  const canDelete = hasPermission('equipment:delete')
  const canExport = hasPermission('equipment:export')
  const canArchive = hasPermission('equipment:archive')
  const [loading, setLoading] = useState(false)
  const [dataSource, setDataSource] = useState([])
  const [total, setTotal] = useState(0)
  const [current, setCurrent] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [searchVersion, setSearchVersion] = useState(0)

  // 搜索
  const [keyword, setKeyword] = useState('')
  const [searchField, setSearchField] = useState('')

  // 工艺位置筛选
  const [processLocationValue, setProcessLocationValue] = useState(null)

  // 高级筛选 Drawer
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [advFilters, setAdvFilters] = useState({
    code: '',
    name: '',
    aliases: '',
    location: '',
    category: undefined,
    status: undefined,
    partType: undefined,
    manufacturerName: ''
  })
  const [appliedFilters, setAppliedFilters] = useState({})

  // 层级导航面包屑（钻取路径）
  const [breadcrumb, setBreadcrumb] = useState([])
  const currentParentId = breadcrumb.length > 0 ? breadcrumb[breadcrumb.length - 1].id : null

  const [workshops, setWorkshops] = useState([])
  const [formVisible, setFormVisible] = useState(false)
  const [editRecord, setEditRecord] = useState(null)
  const [addSubParentId, setAddSubParentId] = useState(null)
  const [treeModalItem, setTreeModalItem] = useState(null)
  const [selectedRowKeys, setSelectedRowKeys] = useState([])
  const [batchArchiveVisible, setBatchArchiveVisible] = useState(false)
  const [archiveFolders, setArchiveFolders] = useState([])
  const [targetFolderId, setTargetFolderId] = useState(null)
  const [batchArchiving, setBatchArchiving] = useState(false)

  // 字段库选项（从全局缓存读取）
  const { getOptions, getTree } = useFieldOptions()
  const [categoryOptions, setCategoryOptions] = useState([])
  const [statusOptions, setStatusOptions] = useState([])
  const [unitOptions, setUnitOptions] = useState([])
  const [processLocationTree, setProcessLocationTree] = useState([])
  const [partTypeOptions, setPartTypeOptions] = useState([])

  // 字段库缓存就绪后同步到本地状态
  useEffect(() => {
    setCategoryOptions(getOptions('equipment.category'))
    setStatusOptions(getOptions('equipment.status'))
    setUnitOptions(getOptions('equipment.quantity_unit'))
    setProcessLocationTree(getTree('equipment.process_location'))
    setPartTypeOptions(getOptions('equipment.part_type'))
    setWorkshops(getOptions('maintenance.workshop'))
  }, [getOptions, getTree])

  // 加载分页数据
  const loadData = async (page = 1, size = pageSize) => {
    setLoading(true)
    try {
      const hasMeaningfulFilters = Object.values(appliedFilters).some(v => v !== undefined && v !== '' && v !== null)
      const hasSearch = keyword?.trim() || processLocationValue?.length > 0 || hasMeaningfulFilters
      const params = { page, pageSize: size, parentId: currentParentId }
      // 搜索/筛选时自动切换为全局搜索（所有层级）
      if (hasSearch) {
        params.includeAllLevels = true
      }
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

      const res = await equipmentApi.page(params)
      const pageData = res.data || {}
      setDataSource(pageData.records || [])
      setTotal(pageData.total || 0)
      setCurrent(pageData.current || 1)
    } catch (error) {
      console.error('加载设备列表失败:', error)
      message.error('加载设备列表失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData(1, pageSize)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchVersion, currentParentId, pageSize])

  const triggerSearch = () => {
    setCurrent(1)
    setBreadcrumb([])
    setSearchVersion(v => v + 1)
  }

  const handleReset = () => {
    setKeyword('')
    setSearchField('')
    setProcessLocationValue(null)
    setAdvFilters({ code: '', name: '', aliases: '', location: '', category: undefined, status: undefined, partType: undefined, manufacturerName: '' })
    setAppliedFilters({})
    setBreadcrumb([])
    setCurrent(1)
    setSearchVersion(v => v + 1)
  }

  // 钻取进入子设备
  const drillDown = (record) => {
    setBreadcrumb(prev => [...prev, { id: record.id, code: record.code, name: record.name }])
    setCurrent(1)
    setKeyword('')
    setSearchField('')
    setSearchVersion(v => v + 1)
  }

  // 面包屑跳转
  const jumpTo = (index) => {
    if (index === -1) {
      setBreadcrumb([])
    } else {
      setBreadcrumb(prev => prev.slice(0, index + 1))
    }
    setCurrent(1)
  }

  // 高级筛选
  const applyAdvancedFilters = () => {
    setAppliedFilters({ ...advFilters })
    setDrawerOpen(false)
    triggerSearch()
  }

  const clearAdvancedFilters = () => {
    setAdvFilters({ code: '', name: '', aliases: '', location: '', category: undefined, status: undefined, partType: undefined, manufacturerName: '' })
    setAppliedFilters({})
    setDrawerOpen(false)
    triggerSearch()
  }

  const openDrawer = () => {
    setAdvFilters({ ...appliedFilters })
    setDrawerOpen(true)
  }

  const updateAdvFilter = (key, value) => {
    setAdvFilters(prev => ({ ...prev, [key]: value }))
  }

  // 已选条件标签
  const activeFilterTags = []
  if (processLocationValue?.length > 0) {
    activeFilterTags.push({ key: 'processLocation', label: `工艺位置: ${processLocationValue.join(' / ')}` })
  }
  if (appliedFilters.code) activeFilterTags.push({ key: 'code', label: `编号包含: ${appliedFilters.code}` })
  if (appliedFilters.name) activeFilterTags.push({ key: 'name', label: `名称包含: ${appliedFilters.name}` })
  if (appliedFilters.aliases) activeFilterTags.push({ key: 'aliases', label: `别名包含: ${appliedFilters.aliases}` })
  if (appliedFilters.location) activeFilterTags.push({ key: 'location', label: `位置包含: ${appliedFilters.location}` })
  if (appliedFilters.category) {
    const opt = categoryOptions.find(o => o.value === appliedFilters.category)
    activeFilterTags.push({ key: 'category', label: `类别: ${opt?.label || appliedFilters.category}` })
  }
  if (appliedFilters.status !== undefined && appliedFilters.status !== '') {
    const opt = statusOptions.find(o => String(o.value) === String(appliedFilters.status))
    activeFilterTags.push({ key: 'status', label: `状态: ${opt?.label || appliedFilters.status}` })
  }
  if (appliedFilters.partType !== undefined && appliedFilters.partType !== '') {
    const opt = partTypeOptions.find(o => String(o.value) === String(appliedFilters.partType))
    activeFilterTags.push({ key: 'partType', label: `件型: ${opt?.label || appliedFilters.partType}` })
  }
  if (appliedFilters.manufacturerName) activeFilterTags.push({ key: 'manufacturerName', label: `厂家: ${appliedFilters.manufacturerName}` })

  const removeFilterTag = (key) => {
    if (key === 'processLocation') {
      setProcessLocationValue(null)
    } else {
      setAppliedFilters(prev => {
        const next = { ...prev }
        delete next[key]
        return next
      })
    }
    triggerSearch()
  }

  const handleDelete = (id) => {
    Modal.confirm({
      title: '确认删除',
      content: '删除后将同步删除所有子设备，确认删除？',
      okType: 'danger',
      onOk: async () => {
        await equipmentApi.delete(id)
        message.success('删除成功')
        loadData(current, pageSize)
      }
    })
  }

  const handleAddSub = (record) => {
    setAddSubParentId(record.id)
    setEditRecord(null)
    setFormVisible(true)
  }

  const columns = [
    {
      title: '',
      dataIndex: 'coverImageUrl',
      width: 56,
      render: (url) => url
        ? (
          <Image
            src={url}
            width={40}
            height={40}
            style={{ objectFit: 'cover', borderRadius: 4, border: '1px solid #e8e8e8' }}
            preview={{ mask: <EyeOutlined style={{ fontSize: 12 }} /> }}
            fallback=""
          />
        )
        : (
          <div style={{ width: 40, height: 40, borderRadius: 4, border: '1px dashed #d9d9d9', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#d9d9d9' }}>
            <PictureOutlined style={{ fontSize: 16 }} />
          </div>
        )
    },
    {
      title: '设备编号',
      dataIndex: 'code',
      width: 150,
      render: (text, record) => (
        <a onClick={() => navigate(`/equipment/${record.id}`)} style={{ fontWeight: 500 }}>{text}</a>
      )
    },
    {
      title: '设备名称',
      dataIndex: 'name',
      width: 200,
      ellipsis: true,
      render: (text, record) => (
        <Space size={4}>
          {record.childCount > 0 ? (
            <Tooltip title={`点击查看 ${record.childCount} 个子设备`}>
              <Button
                type="link"
                size="small"
                style={{ padding: 0, height: 'auto' }}
                icon={<FolderOpenOutlined style={{ color: '#fa8c16' }} />}
                onClick={() => setTreeModalItem(record)}
              >
                <span style={{ fontWeight: 500 }}>{text || '-'}</span>
              </Button>
            </Tooltip>
          ) : (
            <Space size={4}>
              <FolderOutlined style={{ color: '#bfbfbf' }} />
              <span>{text || '-'}</span>
            </Space>
          )}
        </Space>
      )
    },
    {
      title: '设备别名',
      dataIndex: 'aliases',
      width: 140,
      ellipsis: true,
      render: v => v || <Text type="secondary">-</Text>
    },
    {
      title: '工艺位置',
      dataIndex: 'processLocation',
      width: 140,
      ellipsis: true,
      render: (text) => text ? (
        <Tooltip title={text}>
          <Tag color="blue" style={{ fontSize: 11 }}>{text}</Tag>
        </Tooltip>
      ) : <Text type="secondary">-</Text>
    },
    {
      title: '类别',
      dataIndex: 'category',
      width: 100,
      ellipsis: true,
      render: v => {
        const option = categoryOptions.find(opt => opt.value === v)
        return option ? option.label : (v || <Text type="secondary">-</Text>)
      }
    },
    {
      title: '使用时间',
      dataIndex: 'useDate',
      width: 110,
      render: v => v ? v : <Text type="secondary">-</Text>
    },
    {
      title: '件型',
      dataIndex: 'partType',
      width: 80,
      render: v => {
        const strV = String(v ?? '')
        const option = partTypeOptions.find(opt => String(opt.value) === strV)
        const label = option ? option.label : (strV === '' ? '-' : strV)
        let color = 'default'
        if (strV === '0') color = 'blue'
        else if (strV === '1') color = 'red'
        else if (strV === '2') color = 'orange'
        else if (strV === '3') color = 'green'
        else if (strV === '2') color = 'orange'
        return <Tag color={color}>{label}</Tag>
      }
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 80,
      render: v => {
        const strV = String(v)
        const option = statusOptions.find(opt => String(opt.value) === strV)
        const label = option ? option.label : v
        let color = 'default'
        if (strV === '1') color = 'success'
        else if (strV === '0') color = 'default'
        else if (strV === '-1') color = 'error'
        else if (strV === '2') color = 'warning'
        else if (strV === '3') color = 'processing'
        return <Tag color={color}>{label || v}</Tag>
      }
    },
    {
      title: '操作',
      width: 160,
      fixed: 'right',
      render: (_, record) => (
        <Space size={4}>
          {canCreate && (
            <Tooltip title="添加子设备">
              <Button size="small" type="text" icon={<PlusCircleOutlined />} onClick={() => handleAddSub(record)} />
            </Tooltip>
          )}
          <Tooltip title="查看详情">
            <Button size="small" type="text" icon={<EyeOutlined />} onClick={() => navigate(`/equipment/${record.id}`)} />
          </Tooltip>
          {canUpdate && (
            <Tooltip title="编辑">
              <Button
                size="small" type="text" icon={<EditOutlined />}
                onClick={() => { setEditRecord(record); setFormVisible(true); setAddSubParentId(null) }}
              />
            </Tooltip>
          )}
          {canDelete && (
            <Tooltip title="删除">
              <Button size="small" type="text" danger icon={<DeleteOutlined />} onClick={() => handleDelete(record.id)} />
            </Tooltip>
          )}
        </Space>
      )
    }
  ]

  return (
    <div className="page-container">
      {/* 搜索栏 */}
      <div className="search-bar">
        <Space direction="vertical" size={8} style={{ flex: 1 }}>
          <Space wrap align="center">
            <Input.Search
              placeholder="搜索编号 / 名称 / 别名 / 型号"
              allowClear
              value={keyword}
              onChange={e => {
                setKeyword(e.target.value)
                if (!e.target.value) triggerSearch()
              }}
              onSearch={triggerSearch}
              size="small"
              style={{ width: 240 }}
            />
            <Select
              size="small"
              value={searchField}
              onChange={setSearchField}
              style={{ width: 90 }}
              options={[
                { value: '', label: '全部字段' },
                { value: 'code', label: '编号' },
                { value: 'name', label: '名称' },
                { value: 'aliases', label: '别名' },
                { value: 'model', label: '型号' },
                { value: 'partType', label: '件型' },
              ]}
            />
            <Cascader
              placeholder="筛选工艺位置"
              style={{ width: 180 }}
              allowClear
              changeOnSelect
              value={processLocationValue}
              options={processLocationTree}
              onChange={(value) => {
                setProcessLocationValue(value || null)
                setBreadcrumb([])
                triggerSearch()
              }}
            />
            <Button size="small" icon={<FilterOutlined />} onClick={openDrawer}>
              高级筛选
            </Button>
            {activeFilterTags.length > 0 && (
              <Button size="small" onClick={handleReset}>清空全部</Button>
            )}
          </Space>

          {/* 已选条件标签 */}
          {activeFilterTags.length > 0 && (
            <Space wrap size={4}>
              {activeFilterTags.map(tag => (
                <Tag
                  key={tag.key}
                  closable
                  onClose={() => removeFilterTag(tag.key)}
                  style={{ marginRight: 0 }}
                >
                  {tag.label}
                </Tag>
              ))}
            </Space>
          )}
        </Space>
        <div style={{ flex: 1 }} />
        {canCreate && (
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => { setEditRecord(null); setAddSubParentId(currentParentId); setFormVisible(true) }}
          >
            新增设备
          </Button>
        )}
        {canExport && (
          <Button icon={<DownloadOutlined />} onClick={() => {
            const kw = keyword?.trim() || null
            const cat = appliedFilters.category || null
            const params = new URLSearchParams()
            if (kw) params.set('keyword', kw)
            if (cat) params.set('category', cat)
            window.open(`/api/equipment/export?${params.toString()}`)
          }}>导出</Button>
        )}
      </div>

      <div className="table-card">
        {/* 层级面包屑导航 */}
        <div style={{ marginBottom: 12 }}>
          <Breadcrumb
            items={[
              {
                title: (
                  <a onClick={() => jumpTo(-1)} style={{ color: breadcrumb.length === 0 ? '#1677ff' : undefined }}>
                    <HomeOutlined /> 全部设备
                  </a>
                )
              },
              ...breadcrumb.map((item, index) => ({
                title: (
                  <a
                    onClick={() => jumpTo(index)}
                    style={{ color: index === breadcrumb.length - 1 ? '#1677ff' : undefined }}
                  >
                    {item.name || item.code}
                  </a>
                )
              }))
            ]}
          />
          {breadcrumb.length > 0 && (
            <div style={{ marginTop: 4, color: '#888', fontSize: 12 }}>
              <RightOutlined style={{ fontSize: 10, marginRight: 4 }} />
              当前显示「{breadcrumb[breadcrumb.length - 1].name || breadcrumb[breadcrumb.length - 1].code}」的直接子设备，点击
              <a onClick={() => jumpTo(-1)} style={{ marginLeft: 4, marginRight: 4 }}>全部设备</a>
              返回顶层
            </div>
          )}
        </div>

        {selectedRowKeys.length > 0 && (canUpdate || canArchive) && (
          <div style={{ margin: '8px 0', padding: '8px 12px', background: '#e6f4ff', borderRadius: 6, display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ fontSize: 13 }}>已选 <b>{selectedRowKeys.length}</b> 台</span>
            {canUpdate && (
              <Select placeholder="批量修改状态" style={{ width: 130 }} options={statusOptions} onChange={(v) => {
                equipmentApi.batchStatus(selectedRowKeys, v).then(() => {
                  message.success('已完成')
                  setSelectedRowKeys([])
                  loadData()
                })
              }} />
            )}
            {canArchive && (
              <Button icon={<FolderOpenOutlined />} onClick={() => {
                archiveFolderApi.list().then(res => {
                  setArchiveFolders(convertFoldersToTree(res.data || []))
                  setTargetFolderId(null)
                  setBatchArchiveVisible(true)
                })
              }}>批量归档</Button>
            )}
            <Button size="small" type="link" onClick={() => setSelectedRowKeys([])}>取消</Button>
          </div>
        )}

        <Table
          rowKey="id"
          rowSelection={(canUpdate || canArchive) ? { selectedRowKeys, onChange: setSelectedRowKeys } : undefined}
          columns={columns}
          dataSource={dataSource}
          loading={loading}
          scroll={{ x: 1200 }}
          size="middle"
          pagination={{
            current,
            pageSize,
            total,
            showSizeChanger: true,
            showQuickJumper: true,
            showTotal: (t, range) => `第 ${range[0]}-${range[1]} 条，共 ${t} 条`,
            pageSizeOptions: ['10', '20', '50', '100'],
            onChange: (page, size) => {
              setCurrent(page)
              setPageSize(size)
              loadData(page, size)
            }
          }}
        />
      </div>

      {/* 高级筛选 Drawer */}
      <Drawer
        title="高级筛选"
        placement="right"
        width={360}
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        footer={
          <Space>
            <Button type="primary" onClick={applyAdvancedFilters}>应用筛选</Button>
            <Button onClick={clearAdvancedFilters}>清空条件</Button>
          </Space>
        }
      >
        <Space direction="vertical" size={16} style={{ width: '100%' }}>
          <div>
            <div style={{ marginBottom: 8, fontWeight: 500 }}>编号包含</div>
            <Input
              placeholder="输入设备编号关键词"
              value={advFilters.code}
              onChange={e => updateAdvFilter('code', e.target.value)}
            />
          </div>
          <div>
            <div style={{ marginBottom: 8, fontWeight: 500 }}>名称包含</div>
            <Input
              placeholder="输入设备名称关键词"
              value={advFilters.name}
              onChange={e => updateAdvFilter('name', e.target.value)}
            />
          </div>
          <div>
            <div style={{ marginBottom: 8, fontWeight: 500 }}>别名包含</div>
            <Input
              placeholder="输入设备别名关键词"
              value={advFilters.aliases}
              onChange={e => updateAdvFilter('aliases', e.target.value)}
            />
          </div>
          <div>
            <div style={{ marginBottom: 8, fontWeight: 500 }}>位置包含</div>
            <Input
              placeholder="输入物理位置关键词"
              value={advFilters.location}
              onChange={e => updateAdvFilter('location', e.target.value)}
            />
          </div>
          <div>
            <div style={{ marginBottom: 8, fontWeight: 500 }}>类别</div>
            <Select
              placeholder="选择设备类别"
              allowClear
              style={{ width: '100%' }}
              value={advFilters.category}
              onChange={v => updateAdvFilter('category', v)}
              options={categoryOptions}
            />
          </div>
          <div>
            <div style={{ marginBottom: 8, fontWeight: 500 }}>状态</div>
            <Select
              placeholder="选择设备状态"
              allowClear
              style={{ width: '100%' }}
              value={advFilters.status}
              onChange={v => updateAdvFilter('status', v)}
              options={statusOptions}
            />
          </div>
          <div>
            <div style={{ marginBottom: 8, fontWeight: 500 }}>件型</div>
            <Select
              placeholder="选择件型"
              allowClear
              style={{ width: '100%' }}
              value={advFilters.partType}
              onChange={v => updateAdvFilter('partType', v)}
              options={partTypeOptions}
            />
          </div>
          <div>
            <div style={{ marginBottom: 8, fontWeight: 500 }}>制造厂家</div>
            <Input
              placeholder="输入厂家名称关键词"
              value={advFilters.manufacturerName}
              onChange={e => updateAdvFilter('manufacturerName', e.target.value)}
            />
          </div>
        </Space>
      </Drawer>

      <EquipmentForm
        open={formVisible}
        record={editRecord}
        parentId={addSubParentId}
        workshops={workshops}
        categoryOptions={categoryOptions}
        statusOptions={statusOptions}
        unitOptions={unitOptions}
        processLocationTree={processLocationTree}
        onClose={() => { setFormVisible(false); setAddSubParentId(null) }}
        onSuccess={() => {
          setFormVisible(false)
          loadData(current, pageSize)
        }}
      />
      {/* 设备树弹窗 */}
      <Modal
        title={`设备树 — ${treeModalItem?.name || treeModalItem?.code || ''}`}
        open={!!treeModalItem}
        onCancel={() => setTreeModalItem(null)}
        footer={null}
        width={640}
        destroyOnHidden
      >
        {treeModalItem && (
          <EquipmentSubTree rootId={treeModalItem.id} currentDevice={treeModalItem} />
        )}
      </Modal>

      <Modal
        title={`批量归档 — 已选 ${selectedRowKeys.length} 台设备`}
        open={batchArchiveVisible}
        onCancel={() => setBatchArchiveVisible(false)}
        onOk={() => {
          if (!targetFolderId) { message.warning('请选择目标文件夹'); return }
          setBatchArchiving(true)
          equipmentArchiveApi.batchMoveToFolder(selectedRowKeys, targetFolderId).then(() => {
            message.success('归档完成')
            setBatchArchiveVisible(false)
            setSelectedRowKeys([])
            loadData()
          }).finally(() => setBatchArchiving(false))
        }}
        confirmLoading={batchArchiving}
      >
        <div style={{ marginBottom: 8, fontSize: 13, color: '#666' }}>选择目标归档文件夹</div>
        <TreeSelect
          style={{ width: '100%' }}
          treeData={archiveFolders}
          placeholder="选择归档文件夹（留空则取消归档）"
          allowClear
          value={targetFolderId}
          onChange={setTargetFolderId}
          treeDefaultExpandAll
        />
      </Modal>
    </div>
  )
}

const convertFoldersToTree = (folders) => {
  const map = {}
  const roots = []
  folders.forEach(f => { map[f.id] = { ...f, value: f.id, title: f.name, key: f.id } })
  folders.forEach(f => {
    if (f.parentId && map[f.parentId]) {
      const parent = map[f.parentId]
      if (!parent.children) parent.children = []
      parent.children.push(map[f.id])
    } else {
      roots.push(map[f.id])
    }
  })
  return roots
}
