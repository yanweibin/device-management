import React, { useEffect, useState, useCallback, useRef, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Card, Descriptions, Tag, Table, Button, Tabs, Space,
  Spin, Empty, Typography, Badge, Tooltip, Popconfirm,
  Radio, App, Image as AntImage, Divider, Row, Col,
  Input, Select, Cascader, Drawer, Modal, Dropdown, Tree, TreeSelect
} from 'antd'
import {
  EditOutlined, PlusOutlined, ToolOutlined,
  PictureOutlined, EyeOutlined, StarFilled,
  StarOutlined, DeleteOutlined, UploadOutlined, LoadingOutlined,
  ReloadOutlined, ApartmentOutlined, ArrowRightOutlined,
  FilterOutlined, FolderOutlined, FolderAddOutlined,
  ExclamationCircleOutlined, FolderOpenOutlined, InboxOutlined
} from '@ant-design/icons'
import { equipmentApi, equipmentImageApi, uploadApi } from '../../api'
import { useFileIntake } from '../../hooks/useFileIntake'
import { archiveFolderApi, equipmentArchiveApi } from '../../api/archiveFolder'
import { useFieldOptions } from '../../contexts/FieldOptionContext'
import { useAuth } from '../../contexts/AuthContext'
import EquipmentForm from './EquipmentForm'
import ParamTreeView from './ParamTreeView'
import './EquipmentTreeView.css'

const { Title, Text } = Typography

// 层级颜色
const LEVEL_COLORS = ['blue', 'green', 'orange', 'purple', 'cyan', 'magenta', 'gold']
function getLevelColor(depth) {
  return LEVEL_COLORS[(depth - 1) % LEVEL_COLORS.length]
}
function getLevelLabel(depth) {
  return `第 ${depth} 级`
}

// 设备状态颜色映射 - 模糊匹配中文状态值
function getStatusColor(status) {
  if (!status) return '#d9d9d9'
  const s = String(status).toLowerCase()
  // 运行/正常/在用 - 绿色
  if (s.includes('运行') || s.includes('正常') || s.includes('在用') || s.includes('使用') || s === '1') return '#52c41a'
  // 停机/故障/维修 - 红色
  if (s.includes('停机') || s.includes('故障') || s.includes('维修') || s.includes('修理') || s === '0') return '#ff4d4f'
  // 检修/保养 - 黄色
  if (s.includes('检修') || s.includes('保养') || s.includes('维护')) return '#faad14'
  // 备用/闲置 - 灰色
  if (s.includes('备用') || s.includes('闲置') || s.includes('停用')) return '#8c8c8c'
  // 其他/未知 - 浅灰
  return '#d9d9d9'
}

// ─── 技术参数 Tab 内容 ─────────────────────────────────────────────────
function ParamTabContent({ params }) {
  if (!params || params.length === 0) return <Empty description="暂无技术参数" />

  const criticalParams = params.filter(p => p.isCritical)
  const nonCriticalParams = params.filter(p => !p.isCritical)

  const renderParamValue = (p) => {
    if (p.paramType === 'boolean') {
      return p.paramValue === true || p.paramValue === 'true' || p.paramValue === '1'
        ? <Tag color="green" size="small">是</Tag>
        : <Tag size="small">否</Tag>
    }
    return <span style={{ color: '#1677ff', fontWeight: 500 }}>{p.paramValue || '-'}</span>
  }

  const renderParamContent = (p) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 }}>
      <span style={{ fontWeight: 500, fontSize: 13, minWidth: 100 }}>
        {p.paramKey}
        {p.isCritical && <Tag color="red" style={{ marginLeft: 4, fontSize: 10, padding: '0 3px', lineHeight: '14px' }}>关键</Tag>}
      </span>
      <span style={{ flex: 1 }}>{renderParamValue(p)}</span>
      {p.unit && <span style={{ color: '#888', fontSize: 11 }}>{p.unit}</span>}
      {p.designValue && (
        <span style={{ color: '#8c8c8c', fontSize: 11 }}>（设计值：{p.designValue}）</span>
      )}
      {p.standardCategoryCode && (
        <Tag style={{ fontSize: 10, padding: '0 3px', lineHeight: '14px', margin: 0 }}>{p.standardCategoryCode}</Tag>
      )}
    </div>
  )

  return (
    <div>
      {criticalParams.length > 0 && (
        <div style={{ marginBottom: 16, padding: '10px 14px', background: '#fff2f0', border: '1px solid #ffccc7', borderRadius: 6 }}>
          <div style={{ fontSize: 13, fontWeight: 500, color: '#cf1322', marginBottom: 8 }}>
            <ExclamationCircleOutlined style={{ marginRight: 4 }} />
            关键参数
          </div>
          <ParamTreeView
            params={criticalParams}
            mode="view"
            defaultExpandLevel={-1}
            renderParamContent={renderParamContent}
            emptyText="暂无关键参数"
          />
        </div>
      )}
      <ParamTreeView
        params={nonCriticalParams}
        mode="view"
        defaultExpandLevel={1}
        renderParamContent={renderParamContent}
        emptyText="暂无技术参数"
      />
    </div>
  )
}

// ─── 图片管理组件 ────────────────────────────────────────────────────────
function ImageTabContent({ equipmentId }) {
  const { message } = App.useApp()
  const { hasPermission } = useAuth()
  const canUpload = hasPermission('equipment:create')
  const canUpdate = hasPermission('equipment:update')
  const canDelete = hasPermission('equipment:delete')
  const [images, setImages] = useState([])
  const [loading, setLoading] = useState(false)
  const [uploadType, setUploadType] = useState('appearance')
  const uploadTypeRef = useRef(uploadType)
  useEffect(() => { uploadTypeRef.current = uploadType }, [uploadType])
  const [previewOpen, setPreviewOpen] = useState(false)
  const [previewSrc, setPreviewSrc] = useState('')
  const fileInputRef = useRef()

  const loadImages = useCallback(async () => {
    if (!equipmentId) return
    setLoading(true)
    try {
      const res = await equipmentImageApi.list(equipmentId)
      setImages(res.data || [])
    } catch { message.error('加载图片失败') }
    finally { setLoading(false) }
  }, [equipmentId])

  useEffect(() => { loadImages() }, [loadImages])

  // 统一文件采集：拖拽 / 粘贴 / 双击选择
  const { getRootProps, getInputProps, uploading, dragging } = useFileIntake({
    accept: 'image/jpeg,image/png,image/gif,image/webp',
    acceptTypes: ['image/'],
    maxSize: 5 * 1024 * 1024,
    successMsg: '',
    onUploaded: async (results) => {
      let ok = 0
      for (const r of results) {
        try {
          await equipmentImageApi.save(equipmentId, {
            imageType: uploadTypeRef.current,
            fileName: r.fileName,
            fileUrl: r.url,
            fileSize: r.fileSize,
          })
          ok++
        } catch { message.error(`「${r.fileName}」保存失败`) }
      }
      if (ok > 0) { message.success(`成功上传 ${ok} 张图片`); await loadImages() }
    },
  })

  const handleSetCover = async (img) => {
    try { await equipmentImageApi.setCover(img.id); message.success('已设为封面'); await loadImages() }
    catch { message.error('操作失败') }
  }

  const handleDelete = async (img) => {
    try { await equipmentImageApi.delete(img.id); message.success('已删除'); await loadImages() }
    catch { message.error('删除失败') }
  }

  const appearance = images.filter(i => i.imageType === 'appearance')
  const nameplate = images.filter(i => i.imageType === 'nameplate')

  const renderImageCard = (img, showCover = false) => (
    <div key={img.id} style={{
      position: 'relative', display: 'inline-block', margin: '0 10px 10px 0',
      width: img.isCover ? 140 : 120, height: img.isCover ? 140 : 120
    }}>
      <div style={{
        width: '100%', height: '100%', borderRadius: 8, overflow: 'hidden',
        border: `2px solid ${img.isCover ? '#faad14' : '#e8e8e8'}`,
        position: 'relative', cursor: 'pointer', background: '#f5f5f5',
        boxShadow: img.isCover ? '0 2px 8px rgba(250,173,20,0.3)' : 'none'
      }}
        onMouseEnter={e => e.currentTarget.querySelector('.img-actions').style.opacity = '1'}
        onMouseLeave={e => e.currentTarget.querySelector('.img-actions').style.opacity = '0'}>
        <img src={img.fileUrl} alt={img.fileName} style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          onError={e => { e.target.style.display = 'none'; e.target.nextSibling.style.display = 'flex' }} />
        <div style={{ display: 'none', width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center', color: '#bfbfbf', fontSize: 28 }}>
          <PictureOutlined />
        </div>
        <div className="img-actions" style={{
          position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.5)', opacity: 0,
          transition: 'opacity 0.2s', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10
        }}>
          <Tooltip title="查看大图">
            <EyeOutlined style={{ color: '#fff', fontSize: 18, cursor: 'pointer' }}
              onClick={() => { setPreviewSrc(img.fileUrl); setPreviewOpen(true) }} />
          </Tooltip>
          {canUpdate && showCover && !img.isCover && (
            <Tooltip title="设为封面">
              <StarOutlined style={{ color: '#faad14', fontSize: 18, cursor: 'pointer' }}
                onClick={() => handleSetCover(img)} />
            </Tooltip>
          )}
          {canDelete && (
            <Popconfirm title="确认删除此图片？" onConfirm={() => handleDelete(img)} okType="danger" okText="删除" cancelText="取消">
              <Tooltip title="删除">
                <DeleteOutlined style={{ color: '#ff4d4f', fontSize: 18, cursor: 'pointer' }} />
              </Tooltip>
            </Popconfirm>
          )}
        </div>
      </div>
      {img.isCover && (
        <div style={{ position: 'absolute', top: 0, left: 0, background: '#faad14', color: '#fff', fontSize: 11, padding: '2px 6px', borderRadius: '8px 0 8px 0', lineHeight: '18px', fontWeight: 500 }}>
          <StarFilled style={{ marginRight: 3 }} />封面
        </div>
      )}
      <div style={{ textAlign: 'center', fontSize: 11, color: '#888', marginTop: 4, width: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {img.fileName}
      </div>
    </div>
  )

  return (
    <Spin spinning={loading} tabIndex={0} onPaste={getRootProps().onPaste}>
      {canUpload && (
      <div
        onDragOver={getRootProps().onDragOver}
        onDragEnter={getRootProps().onDragEnter}
        onDragLeave={getRootProps().onDragLeave}
        onDrop={getRootProps().onDrop}
        onDoubleClick={getRootProps().onDoubleClick}
        style={{
          display: 'flex', alignItems: 'center', gap: 16, marginBottom: 20,
          padding: '12px 16px', background: dragging ? '#e6f7ff' : '#fafafa', border: `1px ${dragging ? 'dashed #1677ff' : 'dashed #d9d9d9'}`, borderRadius: 8, transition: 'all 0.2s'
        }}
      >
        <span style={{ fontSize: 13, color: '#555', whiteSpace: 'nowrap' }}>上传类型：</span>
        <Radio.Group value={uploadType} onChange={e => setUploadType(e.target.value)}>
          <Radio value="appearance">外观照片</Radio>
          <Radio value="nameplate">铭牌照片</Radio>
        </Radio.Group>
        <Button icon={uploading ? <LoadingOutlined /> : <UploadOutlined />} disabled={uploading}
          onClick={getRootProps().onDoubleClick}>
          {uploading ? '上传中...' : '选择图片上传'}
        </Button>
        <Text type="secondary" style={{ fontSize: 12 }}>支持 JPG/PNG/WebP/GIF，单张不超过 5MB，可拖拽、双击此区域或按 Ctrl+V 粘贴图片</Text>
        <input {...getInputProps()} style={{ display: 'none' }} />
      </div>
      )}

      <div style={{ marginBottom: 24 }}>
        <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
          <StarFilled style={{ color: '#faad14' }} />
          <span>外观照片</span>
          <Badge count={appearance.length} color="gold" style={{ fontSize: 11 }} />
          {appearance.some(i => i.isCover) && (
            <Text type="secondary" style={{ fontSize: 12 }}>（封面 1 张）</Text>
          )}
        </div>
        {appearance.length === 0
          ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无外观照片" style={{ padding: '20px 0' }} />
          : <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start' }}>
              {appearance.map(img => renderImageCard(img, true))}
            </div>
        }
      </div>

      <div>
        <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
          <PictureOutlined />
          <span>铭牌照片</span>
          <Badge count={nameplate.length} style={{ fontSize: 11, backgroundColor: '#999' }} />
        </div>
        {nameplate.length === 0
          ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无铭牌照片" style={{ padding: '20px 0' }} />
          : <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start' }}>
              {nameplate.map(img => renderImageCard(img, false))}
            </div>
        }
      </div>

      {previewOpen && (
        <AntImage.PreviewGroup preview={{ visible: previewOpen, onVisibleChange: v => setPreviewOpen(v) }}>
          <AntImage src={previewSrc} style={{ display: 'none' }} />
        </AntImage.PreviewGroup>
      )}
    </Spin>
  )
}

// ─── 详情面板 ────────────────────────────────────────────────────────────
function DetailPanel({ detail, directChildCount, workshops, onEdit, onRefresh }) {
  const navigate = useNavigate()
  const { hasPermission } = useAuth()
  if (!detail) return <Empty description="请在左侧选择设备" style={{ marginTop: 80 }} />

  const levelDepth = detail.levelDepth || 1
  const levelColor = getLevelColor(levelDepth)
  const levelLabel = getLevelLabel(levelDepth)

  const tabItems = [
    {
      key: 'params',
      label: `技术参数 (${detail.params?.length || 0})`,
      children: <ParamTabContent params={detail.params} />
    },
    {
      key: 'children',
      label: `组成零件/子设备 (${directChildCount})`,
      children: directChildCount > 0 ? (
        <div>
          <Text type="secondary" style={{ fontSize: 12, marginBottom: 8, display: 'block' }}>
            该设备共有 {directChildCount} 个直接子设备，点击可进入详情页查看
          </Text>
          <Button type="primary" size="small" icon={<EyeOutlined />} onClick={() => navigate(`/equipment/${detail.id}`)}>
            进入设备详情页查看子设备
          </Button>
        </div>
      ) : <Empty description="暂无子设备" />
    },
    {
      key: 'images',
      label: (
        <Space size={6}>
          <PictureOutlined />
          设备图片
        </Space>
      ),
      children: <ImageTabContent equipmentId={detail.id} />
    }
  ]

  return (
    <div>
      <div style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <Title level={4} style={{ margin: 0 }}>
          {detail.code} &nbsp;
          <Text type="secondary" style={{ fontSize: 16 }}>{detail.name}</Text>
        </Title>
        <Tag color={levelColor}>{levelLabel}</Tag>
        <Tag color={detail.status === 1 ? 'success' : 'default'}>
          {detail.status === 1 ? '在用' : '停用'}
        </Tag>
        {detail.childCount > 0 && (
          <Badge count={detail.childCount} color="#fa8c16" style={{ fontSize: 11 }} />
        )}
        <div style={{ flex: 1 }} />
        <Space>
          <Button icon={<EyeOutlined />} size="small" onClick={() => navigate(`/equipment/${detail.id}`)}>
            进入详情页
          </Button>
          {hasPermission('equipment:update') && (
            <Button icon={<EditOutlined />} size="small" onClick={onEdit}>
              编辑
            </Button>
          )}
          <Button icon={<ReloadOutlined />} size="small" onClick={onRefresh}>
            刷新
          </Button>
        </Space>
      </div>

      {detail.path && (
        <div style={{
          marginBottom: 16, padding: '8px 12px', background: '#f6ffed',
          border: '1px solid #b7eb8f', borderRadius: 6, fontSize: 13, color: '#389e0d',
          display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap'
        }}>
          <ApartmentOutlined />
          <span style={{ fontWeight: 500 }}>设备路径：</span>
          {detail.path.split('>').map((part, idx, arr) => (
            <React.Fragment key={idx}>
              <span>{part.trim()}</span>
              {idx < arr.length - 1 && <ArrowRightOutlined style={{ fontSize: 10, color: '#8c8c8c' }} />}
            </React.Fragment>
          ))}
        </div>
      )}

      <Card style={{ marginBottom: 16, borderRadius: 8 }}>
        <Descriptions bordered column={3} size="small">
          <Descriptions.Item label="设备编号">{detail.code}</Descriptions.Item>
          <Descriptions.Item label="设备名称">{detail.name || '-'}</Descriptions.Item>
          <Descriptions.Item label="设备级别">
            <Tooltip title="根据设备在层级树中的实际位置动态计算">
              <Tag color={levelColor} style={{ fontSize: 13, padding: '2px 10px' }}>{levelLabel}</Tag>
            </Tooltip>
          </Descriptions.Item>
          {detail.aliases && (
            <Descriptions.Item label="设备别名" span={2}>
              {detail.aliases.split(/[、,，;；]/).filter(Boolean).map((alias, idx) => (
                <Tag key={idx} color="blue" style={{ marginBottom: 4 }}>{alias.trim()}</Tag>
              ))}
            </Descriptions.Item>
          )}
          <Descriptions.Item label="设备型号">{detail.model || '-'}</Descriptions.Item>
          <Descriptions.Item label="制造厂家">{detail.manufacturerName || '-'}</Descriptions.Item>
          <Descriptions.Item label="数量">
            {detail.quantityNum ? `${detail.quantityNum} ${detail.quantityUnit || ''}` : '-'}
          </Descriptions.Item>
          <Descriptions.Item label="所属车间">{detail.workshopName || '-'}</Descriptions.Item>
          <Descriptions.Item label="设备位置">
            {detail.location ? <Text>{detail.location}</Text> : <Text type="secondary">-</Text>}
          </Descriptions.Item>
          <Descriptions.Item label="工艺位置">
            {detail.processLocation ? <Text>{detail.processLocation}</Text> : <Text type="secondary">-</Text>}
          </Descriptions.Item>
          <Descriptions.Item label="状态">
            <Tag color={detail.status === 1 ? 'success' : 'default'}>{detail.status === 1 ? '在用' : '停用'}</Tag>
          </Descriptions.Item>
          <Descriptions.Item label="件型">
            {(() => {
              const v = String(detail.partType ?? detail.isVulnerable ?? '')
              const colorMap = { '0': 'blue', '1': 'red', '2': 'orange', '3': 'green' }
              const labelMap = { '0': '标准件', '1': '易损件', '2': '关键件', '3': '主机' }
              return v in labelMap
                ? <Tag color={colorMap[v]} style={{ fontSize: 12, padding: '2px 8px' }}>{labelMap[v]}</Tag>
                : <Tag style={{ fontSize: 12, padding: '2px 8px' }}>未分类</Tag>
            })()}
          </Descriptions.Item>
          <Descriptions.Item label="设备类别">{detail.category || '-'}</Descriptions.Item>
          <Descriptions.Item label="厂家">{detail.manufacturerName || '-'}</Descriptions.Item>
          <Descriptions.Item label="合同信息">{detail.contractInfo || '-'}</Descriptions.Item>
          <Descriptions.Item label="投用时间">{detail.useDate || '-'}</Descriptions.Item>
        </Descriptions>
      </Card>

      <Card style={{ borderRadius: 8 }}>
        <Tabs items={tabItems} />
      </Card>
    </div>
  )
}

// ─── 文件夹管理面板 ────────────────────────────────────────────────────────
function FolderPanel({ folderId, folderName, onRename, onAddSub, onDelete }) {
  const { hasPermission } = useAuth()
  const canArchive = hasPermission('equipment:archive')
  const isUncategorized = folderId === 0 || String(folderId) === '0'
  return (
    <div>
      <div style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 12 }}>
        <Title level={4} style={{ margin: 0 }}>
          <FolderOutlined style={{ color: '#faad14', marginRight: 8 }} />
          {folderName}
        </Title>
        <Tag color="gold">归档文件夹</Tag>
      </div>
      <Card style={{ marginBottom: 16, borderRadius: 8 }}>
        <Space>
          {!isUncategorized && canArchive && (
            <>
              <Button icon={<EditOutlined />} onClick={() => onRename(folderName)}>重命名</Button>
              <Button icon={<PlusOutlined />} onClick={onAddSub}>新建子文件夹</Button>
              <Popconfirm title="删除后，文件夹内的设备将归入「未归档」" onConfirm={onDelete} okType="danger">
                <Button danger icon={<DeleteOutlined />}>删除</Button>
              </Popconfirm>
            </>
          )}
          {!isUncategorized && !canArchive && (
            <Text type="secondary">当前账号没有归档管理权限</Text>
          )}
          {isUncategorized && (
            <Text type="secondary">「未归档」是系统虚拟文件夹，收纳所有未归类设备，不可编辑或删除</Text>
          )}
        </Space>
      </Card>
    </div>
  )
}

// ─── 主页面 ──────────────────────────────────────────────────────────────
export default function EquipmentTreeView() {
  const { message } = App.useApp()
  const navigate = useNavigate()
  const { hasPermission } = useAuth()
  const canArchive = hasPermission('equipment:archive')
  const [treeRaw, setTreeRaw] = useState([])
  const treeContainerRef = useRef(null)
  const [selectedId, setSelectedId] = useState(null)
  const [detail, setDetail] = useState(null)
  const [directChildCount, setDirectChildCount] = useState(0)
  const [treeLoading, setTreeLoading] = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)
  const [formVisible, setFormVisible] = useState(false)

  // 归档文件夹管理
  const [folderAddVisible, setFolderAddVisible] = useState(false)
  const [folderAddName, setFolderAddName] = useState('')
  const [folderRenameId, setFolderRenameId] = useState(null)
  const [folderRenameName, setFolderRenameName] = useState('')
  const [selectedFolderName, setSelectedFolderName] = useState('')

  // 右键菜单节点（对齐 CategoryTreePanel 模式）
  const [contextMenuNode, setContextMenuNode] = useState(null)

  // 移动到归档文件夹弹窗
  const [moveToFolderVisible, setMoveToFolderVisible] = useState(false)
  const [moveTargetDevice, setMoveTargetDevice] = useState(null)
  const [archiveFolderTree, setArchiveFolderTree] = useState([])
  const [selectedTargetFolderId, setSelectedTargetFolderId] = useState(null)
  const [moveLoading, setMoveLoading] = useState(false)
  const [batchAddVisible, setBatchAddVisible] = useState(false)
  const [batchAddFolder, setBatchAddFolder] = useState(null)
  const [deviceListData, setDeviceListData] = useState([])
  const [deviceListTotal, setDeviceListTotal] = useState(0)
  const [deviceListLoading, setDeviceListLoading] = useState(false)
  const [deviceListPage, setDeviceListPage] = useState(1)
  const [deviceListPageSize, setDeviceListPageSize] = useState(20)
  const [deviceListKeyword, setDeviceListKeyword] = useState('')
  const [selectedDeviceIds, setSelectedDeviceIds] = useState([])
  const [batchAddLoading, setBatchAddLoading] = useState(false)
  const [deviceSearchTrigger, setDeviceSearchTrigger] = useState(0)

  // 搜索筛选状态
  const [keyword, setKeyword] = useState('')
  const [searchField, setSearchField] = useState('')
  // 搜索防抖：实际用于过滤的关键词
  const [debouncedKeyword, setDebouncedKeyword] = useState('')
  const debounceTimerRef = useRef(null)
  const [processLocationValue, setProcessLocationValue] = useState(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [advFilters, setAdvFilters] = useState({
    code: '', name: '', aliases: '', location: '',
    category: undefined, status: undefined, partType: undefined, manufacturerName: ''
  })
  const [appliedFilters, setAppliedFilters] = useState({})
  const [searchExpandedMap, setSearchExpandedMap] = useState({})

  // 展开/折叠状态
  const [internalExpandedKeys, setInternalExpandedKeys] = useState([])
  // 用于 titleRender 中的点击判断，避免 selectedId 变化导致所有节点重渲染
  const selectedIdRef = useRef(selectedId)
  useEffect(() => { selectedIdRef.current = selectedId }, [selectedId])

  // 搜索防抖：延迟 300ms 更新 debouncedKeyword，减少过滤/渲染频率
  useEffect(() => {
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current)
    debounceTimerRef.current = setTimeout(() => {
      setDebouncedKeyword(keyword)
    }, 300)
    return () => { if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current) }
  }, [keyword])

  // 字段库选项
  const { getOptions, getTree } = useFieldOptions()
  const [categoryOptions, setCategoryOptions] = useState([])
  const [statusOptions, setStatusOptions] = useState([])
  const [partTypeOptions, setPartTypeOptions] = useState([])
  const [unitOptions, setUnitOptions] = useState([])
  const [processLocationTree, setProcessLocationTree] = useState([])
  const [cachedWorkshops, setCachedWorkshops] = useState([])

  useEffect(() => {
    setCategoryOptions(getOptions('equipment.category'))
    setStatusOptions(getOptions('equipment.status'))
    setPartTypeOptions(getOptions('equipment.part_type'))
    setUnitOptions(getOptions('equipment.quantity_unit'))
    setProcessLocationTree(getTree('equipment.process_location'))
    setCachedWorkshops(getOptions('maintenance.workshop'))
  }, [getOptions, getTree])

  // 加载设备详情
  const loadDetail = useCallback(async (id) => {
    if (!id) return
    setDetailLoading(true)
    try {
      const [d, c] = await Promise.all([equipmentApi.detail(id), equipmentApi.children(id)])
      setDetail(d.data)
      setDirectChildCount((c.data || []).length)
    } catch { message.error('加载设备详情失败') }
    finally { setDetailLoading(false) }
  }, [])

  // 文件夹选中
  const handleFolderSelect = useCallback((folderId, folderName) => {
    setSelectedId(folderId)
    setSelectedFolderName(folderName)
    setDetail(null)
    setDirectChildCount(0)
  }, [])

  // 树节点选中（适配 Ant Design Tree 的 onSelect 签名）
  // 注意：onSelect 仅在 selectedKeys 变化时触发，点击已选中节点不会触发此回调。
  // 已选中节点的展开/收拢切换由 titleRender 中的 onClick 处理。
  const handleTreeSelect = useCallback((selectedKeys, info) => {
    const id = selectedKeys[0]
    const idStr = String(id)
    if (!id) return
    const node = info?.node
    if (node?.nodeType === 'folder') {
      handleFolderSelect(id, node.title || node.name || '文件夹')
    } else {
      setSelectedId(id)
      setSelectedFolderName('')
      loadDetail(id)
    }
    // 选中节点时自动展开（仅展开，不收拢；收拢由 titleRender onClick 或三角箭头 onExpand 处理）
    if (node?.children && node.children.length > 0) {
      setInternalExpandedKeys(prev =>
        prev.includes(idStr) ? prev : [...prev, idStr]
      )
    }
  }, [loadDetail, handleFolderSelect])

  // 加载树
  const loadTree = useCallback(async () => {
    setTreeLoading(true)
    try {
      const res = await equipmentApi.tree()
      setTreeRaw(res.data || [])
    } catch { message.error('加载设备树失败') }
    finally { setTreeLoading(false) }
  }, [])

  useEffect(() => { loadTree() }, [loadTree])

  // 首次加载自动选中第一个设备
  useEffect(() => {
    if (treeRaw.length > 0 && !selectedId) {
      const findFirstDevice = (nodes) => {
        for (const n of nodes) {
          if (n.nodeType !== 'folder') return n
          if (n.children) { const f = findFirstDevice(n.children); if (f) return f }
        }
        return null
      }
      const first = findFirstDevice(treeRaw)
      if (first) { setSelectedId(first.id); loadDetail(first.id) }
    }
  }, [treeRaw])

  const handleRefresh = () => { loadTree(); if (selectedId) loadDetail(selectedId) }
  const handleEdit = () => { setFormVisible(true) }

  // ─── 文件夹 CRUD ─────────────────────────────────────────────────────────
  const handleCreateFolder = async (parentId) => {
    if (!folderAddName || !folderAddName.trim()) { message.warning('请输入文件夹名称'); return }
    try {
      await archiveFolderApi.create(folderAddName.trim(), parentId === 0 ? null : parentId)
      message.success('文件夹已创建')
      setFolderAddVisible(false); setFolderAddName(''); loadTree()
    } catch { message.error('创建失败') }
  }

  const handleRenameFolder = async () => {
    if (!folderRenameName || !folderRenameName.trim()) { message.warning('请输入新名称'); return }
    try {
      await archiveFolderApi.rename(folderRenameId, folderRenameName.trim())
      message.success('已重命名')
      setFolderRenameId(null); setFolderRenameName('')
      setSelectedFolderName(folderRenameName.trim())
      loadTree()
    } catch { message.error('重命名失败') }
  }

  const handleDeleteFolder = async (id) => {
    try {
      await archiveFolderApi.delete(id)
      message.success('文件夹已删除')
      setSelectedId(null); setSelectedFolderName(''); loadTree()
    } catch { message.error('删除失败') }
  }

  // ─── 设备右键菜单项 ─────────────────────────────────────────────────────
  const getDeviceMenuItems = (nodeData) => {
    if (!canArchive) return []
    const isTopLevel = !nodeData.parentId || String(nodeData.parentId) === '0'
    const childCount = countAllChildren(nodeData)
    const label = isTopLevel
      ? '移动到归档文件夹'
      : `移动到归档文件夹（将移动根设备及 ${childCount} 个子设备）`
    return [
      {
        key: 'move-to-archive',
        icon: <InboxOutlined />,
        label,
        onClick: () => handleMoveToFolder(nodeData)
      }
    ]
  }

  // 统计设备及其所有子孙设备数量
  const countAllChildren = (node) => {
    if (!node.children || node.children.length === 0) return 0
    let count = node.children.length
    for (const c of node.children) {
      count += countAllChildren(c)
    }
    return count
  }

  // 找到设备在树中的根设备（parent_id == null 的祖先）
  const findRootDevice = (nodes, targetId, parentChain = []) => {
    for (const node of nodes) {
      if (String(node.id) === String(targetId)) {
        // 从 parentChain 中找最后一个设备节点（即根设备）
        for (let i = parentChain.length - 1; i >= 0; i--) {
          if (parentChain[i].nodeType !== 'folder') return parentChain[i]
        }
        return node
      }
      if (node.children) {
        const found = findRootDevice(node.children, targetId, [...parentChain, node])
        if (found) return found
      }
    }
    return null
  }

  // 点击"移动到归档文件夹"
  const handleMoveToFolder = async (nodeData) => {
    // 找到根设备（如果当前设备是子设备）
    const rootDevice = findRootDevice(treeRaw, nodeData.id)
    const targetDevice = rootDevice || nodeData
    const childCount = countAllChildren(targetDevice)

    setMoveTargetDevice({
      id: targetDevice.id,
      name: targetDevice.name || targetDevice.title,
      childCount,
      isTopLevel: !targetDevice.parentId || String(targetDevice.parentId) === '0'
    })
    setSelectedTargetFolderId(null)

    // 加载归档文件夹列表
    try {
      const res = await archiveFolderApi.list()
      const folders = res.data || []
      // 构建 TreeSelect 需要的树形结构
      const buildTree = (items, parentId) => {
        return items
          .filter(item => String(item.parentId || '0') === String(parentId))
          .map(item => ({
            value: item.id,
            title: item.name,
            children: buildTree(items, item.id)
          }))
      }
      setArchiveFolderTree(buildTree(folders, 0))
    } catch {
      message.error('加载归档文件夹失败')
      setArchiveFolderTree([])
    }

    setMoveToFolderVisible(true)
  }

  // 确认移动
  const handleConfirmMove = async () => {
    if (!moveTargetDevice) return
    setMoveLoading(true)
    try {
      // 1. 先记录滚动位置（避免树刷新后跳到顶部）
      const scrollTop = treeContainerRef.current?.scrollTop || 0
      const movedId = moveTargetDevice.id

      // 2. 调用后端 API
      await equipmentArchiveApi.moveToFolder(movedId, selectedTargetFolderId)

      // 3. 局部更新 treeRaw：把被移动的设备从原位置移除，加入目标文件夹
      setTreeRaw(prev => {
        // 深拷贝避免直接修改 state
        const next = JSON.parse(JSON.stringify(prev))
        let movedNode = null

        // 递归从原位置移除
        const removeFromTree = (nodes) => {
          for (let i = 0; i < nodes.length; i++) {
            if (String(nodes[i].id) === String(movedId)) {
              movedNode = nodes.splice(i, 1)[0]
              return true
            }
            if (nodes[i].children?.length && removeFromTree(nodes[i].children)) return true
          }
          return false
        }
        removeFromTree(next)

        // 加入目标位置
        if (movedNode) {
          // 移出归档（folderId 为 null）→ 放回「未归档」虚拟文件夹
          if (selectedTargetFolderId === null || selectedTargetFolderId === undefined) {
            let uncategorized = next.find(n => n.nodeType === 'folder' && (n.id === 0 || String(n.id) === '0'))
            if (!uncategorized) {
              uncategorized = { id: 0, name: '未归档', nodeType: 'folder', children: [] }
              next.unshift(uncategorized)
            }
            if (!uncategorized.children) uncategorized.children = []
            // 清空 archiveFolderId 字段
            movedNode.archiveFolderId = null
            uncategorized.children.push(movedNode)
          } else {
            // 移动到指定文件夹
            const findFolder = (nodes) => {
              for (const n of nodes) {
                if (String(n.id) === String(selectedTargetFolderId) && n.nodeType === 'folder') return n
                if (n.children) { const f = findFolder(n.children); if (f) return f }
              }
              return null
            }
            const targetFolder = findFolder(next)
            if (targetFolder) {
              if (!targetFolder.children) targetFolder.children = []
              movedNode.archiveFolderId = selectedTargetFolderId
              targetFolder.children.push(movedNode)
            }
          }
        }
        return next
      })

      message.success(selectedTargetFolderId ? '已移动到归档文件夹' : '已移出归档文件夹')
      setMoveToFolderVisible(false)
      setMoveTargetDevice(null)
      setSelectedTargetFolderId(null)

      // 4. 恢复滚动位置（树渲染后）
      requestAnimationFrame(() => {
        if (treeContainerRef.current) treeContainerRef.current.scrollTop = scrollTop
      })

      // 5. 自动定位下一未归档设备
      setTimeout(() => {
        setTreeRaw(current => {
          const next = findNextUncategorizedDevice(current, movedId)
          if (next) {
            setSelectedId(next.id)
            setSelectedFolderName('')
            loadDetail(next.id)
            // 滚动到该节点
            setTimeout(() => scrollToNode(next.id), 50)
          } else {
            // 没有下一个未归档设备
            if (selectedId === movedId || String(selectedId) === String(movedId)) {
              setSelectedId(null)
              setDetail(null)
              setSelectedFolderName('')
            }
            message.info('「未归档」中已无其他设备')
          }
          return current
        })
      }, 100)
    } catch {
      message.error('移动失败')
    } finally {
      setMoveLoading(false)
    }
  }

  // 取消移动
  const handleCancelMove = () => {
    setMoveToFolderVisible(false)
    setMoveTargetDevice(null)
    setSelectedTargetFolderId(null)
  }

  // ─── 批量添加设备到归档文件夹 ────────────────────────────────────────────
  const loadDeviceList = async (page = 1, pageSize = 20, keyword = '') => {
    setDeviceListLoading(true)
    try {
      const res = await equipmentApi.page({ page, pageSize, keyword: keyword || undefined, unarchivedOnly: true })
      const data = res.data
      setDeviceListData(data.records || [])
      setDeviceListTotal(data.total || 0)
    } catch {
      message.error('加载设备列表失败')
    } finally {
      setDeviceListLoading(false)
    }
  }

  const handleBatchAdd = async () => {
    if (selectedDeviceIds.length === 0) { message.warning('请至少选择一个设备'); return }
    if (!batchAddFolder) return
    setBatchAddLoading(true)
    try {
      const res = await equipmentArchiveApi.batchMoveToFolder(selectedDeviceIds, batchAddFolder.id)
      message.success(`成功添加 ${res.success} 个设备到「${batchAddFolder.title}」${res.fail > 0 ? `，${res.fail} 个失败` : ''}`)
      setBatchAddVisible(false)
      setBatchAddFolder(null)
      setSelectedDeviceIds([])
      loadTree()
    } catch {
      message.error('批量添加失败')
    } finally {
      setBatchAddLoading(false)
    }
  }

  useEffect(() => {
    if (batchAddVisible) {
      loadDeviceList(deviceListPage, deviceListPageSize, deviceListKeyword)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batchAddVisible, deviceListPage, deviceListPageSize, deviceSearchTrigger])

  // 找到「未归档」虚拟文件夹中，被移动设备的下一个设备节点
  const findNextUncategorizedDevice = (treeData, movedId) => {
    const uncategorized = treeData.find(n => n.nodeType === 'folder' && (n.id === 0 || String(n.id) === '0'))
    if (!uncategorized?.children?.length) return null
    const idx = uncategorized.children.findIndex(c => String(c.id) === String(movedId))
    if (idx === -1) return null
    // 返回下一个（按数组顺序）
    return uncategorized.children[idx + 1] || null
  }

  // 滚动到指定设备节点
  const scrollToNode = (deviceId) => {
    if (!treeContainerRef.current) return
    const container = treeContainerRef.current
    // antd Tree 自动给每个 .ant-tree-treenode 加 data-key 属性
    const targetEl = container.querySelector(`.ant-tree-treenode[data-key="${deviceId}"]`)
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
  }

  // ─── 批量移动选中设备 ──────────────────────────────────────────────────
  // ─── 文件夹右键菜单项（对齐 CategoryTreePanel 模式） ─────────────────────
  const getFolderMenuItems = (node) => {
    if (!canArchive) return []
    return [
      {
        key: 'create-sub',
        icon: <PlusOutlined />,
        label: `在「${node.title}」下新建子文件夹`,
        onClick: () => {
          setSelectedId(node.id); setSelectedFolderName(node.title)
          setFolderAddVisible(true); setFolderAddName('')
        }
      },
      {
        key: 'add-devices',
        icon: <InboxOutlined />,
        label: `添加设备到本文件夹`,
        onClick: () => {
          setBatchAddFolder(node)
          setBatchAddVisible(true)
          setDeviceListPage(1)
          setDeviceListKeyword('')
          setSelectedDeviceIds([])
        }
      },
      { type: 'divider' },
      {
        key: 'rename',
        icon: <EditOutlined />,
        label: `重命名「${node.title}」`,
        onClick: () => { setFolderRenameId(node.id); setFolderRenameName(node.title) }
      },
      {
        key: 'delete',
        icon: <DeleteOutlined />,
        label: `删除「${node.title}」`,
        danger: true,
        onClick: () => handleDeleteFolder(node.id)
      }
    ]
  }

  // 合并展开状态（必须在 renderTitle 之前声明，因为 renderTitle 依赖它）
  const mergedExpandedKeys = useMemo(() => {
    const searchKeys = Object.keys(searchExpandedMap).filter(k => searchExpandedMap[k])
    return [...new Set([...internalExpandedKeys, ...searchKeys])]
  }, [internalExpandedKeys, searchExpandedMap])

  // ─── 树节点标题渲染（精致卡片风 + 图标升级 + 信息密度优化） ──────────────────
  const renderTitle = useCallback((nodeData) => {
    const kw = debouncedKeyword?.trim().toLowerCase()
    const hl = (text) => {
      if (!kw || !text) return text || '-'
      const s = String(text), idx = s.toLowerCase().indexOf(kw)
      if (idx === -1) return s
      return <>{s.slice(0, idx)}<span style={{ background: '#fff566', padding: '0 1px', borderRadius: 2, fontWeight: 500 }}>{s.slice(idx, idx + kw.length)}</span>{s.slice(idx + kw.length)}</>
    }

    // 点击已选中节点时，手动切换展开/收拢（因为 onSelect 不会触发）
    const handleTitleClick = (e) => {
      const nodeId = String(nodeData.id)
      const hasChildren = nodeData.children && nodeData.children.length > 0
      if (String(selectedIdRef.current) === nodeId && hasChildren) {
        e.stopPropagation()
        setInternalExpandedKeys(prev =>
          prev.includes(nodeId) ? prev.filter(k => k !== nodeId) : [...prev, nodeId]
        )
      }
    }

    if (nodeData.nodeType === 'folder') {
      const isUncategorized = nodeData.id === 0 || String(nodeData.id) === '0'
      const isExpanded = mergedExpandedKeys.includes(String(nodeData.id))
      const folderContent = (
        <span
          onClick={handleTitleClick}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '2px 0', userSelect: 'none' }}
        >
          {isExpanded
            ? <FolderOpenOutlined style={{ color: '#faad14', fontSize: 14 }} />
            : <FolderOutlined style={{ color: '#faad14', fontSize: 14 }} />
          }
          <Text style={{ fontSize: 13 }}>{nodeData.title}</Text>
          {nodeData.children && nodeData.children.length > 0 && (
            <Text type="secondary" style={{ fontSize: 11 }}>({nodeData.children.length})</Text>
          )}
        </span>
      )
      if (isUncategorized) return folderContent
      return (
        <Dropdown menu={{ items: getFolderMenuItems(nodeData) }} trigger={['contextMenu']}>
          {folderContent}
        </Dropdown>
      )
    }

    // 设备节点 - 精致卡片风 + 状态圆点 + 两行布局
    const hasChildren = nodeData.children && nodeData.children.length > 0
    const statusColor = getStatusColor(nodeData.status)
    const hasSecondaryInfo = nodeData.aliases || nodeData.code

    // 状态圆点组件
    const statusDot = (
      <span style={{
        width: 6,
        height: 6,
        borderRadius: '50%',
        backgroundColor: statusColor,
        flexShrink: 0,
        marginRight: 2
      }} />
    )

    // 设备图标 - 有子设备用文件夹图标（蓝色主题，区分文件夹的黄色），无子设备用 ToolOutlined
    const deviceIsExpanded = mergedExpandedKeys.includes(String(nodeData.id))
    const deviceIcon = hasChildren
      ? (deviceIsExpanded
          ? <FolderOpenOutlined style={{ color: '#1677ff', fontSize: 14 }} />
          : <FolderOutlined style={{ color: '#1677ff', fontSize: 14 }} />)
      : <ToolOutlined style={{ color: '#8c8c8c', fontSize: 14 }} />

    // 单行布局（无别名且无编码）
    if (!hasSecondaryInfo) {
      const singleLineContent = (
        <span
          onClick={handleTitleClick}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            userSelect: 'none',
            width: '100%',
            overflow: 'hidden'
          }}
        >
          {statusDot}
          {deviceIcon}
          <Tooltip title={nodeData.title} placement="topLeft">
            <Text style={{ fontSize: 13, fontWeight: 500, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{hl(nodeData.title)}</Text>
          </Tooltip>
        </span>
      )
      return (
        <Dropdown menu={{ items: getDeviceMenuItems(nodeData) }} trigger={['contextMenu']}>
          {singleLineContent}
        </Dropdown>
      )
    }

    // 两行布局（有别名或编码）
    const twoLineContent = (
      <span
        onClick={handleTitleClick}
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 2,
          userSelect: 'none',
          width: '100%',
          padding: '2px 0',
          overflow: 'hidden'
        }}
      >
        {/* 第一行：状态圆点 + 图标 + 设备名称 */}
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, overflow: 'hidden' }}>
          {statusDot}
          {deviceIcon}
          <Tooltip title={nodeData.title} placement="topLeft">
            <Text style={{ fontSize: 13, fontWeight: 500, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{hl(nodeData.title)}</Text>
          </Tooltip>
        </span>
        {/* 第二行：别名 + 编码（与图标对齐缩进） */}
        <span style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          marginLeft: 28,
          fontSize: 11,
          color: '#8c8c8c',
          overflow: 'hidden',
          whiteSpace: 'nowrap',
          textOverflow: 'ellipsis'
        }}>
          {nodeData.aliases && <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{hl(nodeData.aliases)}</span>}
          {nodeData.aliases && nodeData.code && <span style={{ color: '#d9d9d9', flexShrink: 0 }}>|</span>}
          {nodeData.code && <span style={{ flexShrink: 0 }}>{hl(nodeData.code)}</span>}
        </span>
      </span>
    )
    return (
      <Dropdown menu={{ items: getDeviceMenuItems(nodeData) }} trigger={['contextMenu']}>
        {twoLineContent}
      </Dropdown>
    )
  }, [debouncedKeyword, mergedExpandedKeys])

  // ─── 树形数据过滤 ────────────────────────────────────────────────────────
  const filterTreeNodes = useCallback((nodes) => {
    const hasActiveFilter = debouncedKeyword?.trim() || processLocationValue?.length > 0 || Object.keys(appliedFilters).length > 0
    if (!hasActiveFilter) { setSearchExpandedMap({}); return { tree: nodes, matchCount: undefined } }

    const kw = debouncedKeyword?.trim().toLowerCase()
    const plFilter = processLocationValue?.length > 0 ? processLocationValue.join('/') : null

    const checkMatch = (node) => {
      if (node.nodeType === 'folder') return false
      if (kw) {
        const code = String(node.code || '').toLowerCase(), name = String(node.name || '').toLowerCase()
        const aliases = String(node.aliases || '').toLowerCase(), model = String(node.model || '').toLowerCase()
        let m = false
        switch (searchField) {
          case 'code': m = code.includes(kw); break
          case 'name': m = name.includes(kw); break
          case 'aliases': m = aliases.includes(kw); break
          case 'model': m = model.includes(kw); break
          case 'partType': m = String(node.partType || '').toLowerCase().includes(kw); break
          default: m = code.includes(kw) || name.includes(kw) || aliases.includes(kw) || model.includes(kw)
        }
        if (!m) return false
      }
      if (plFilter && !String(node.processLocation || '').includes(plFilter)) return false
      if (appliedFilters.code && !String(node.code || '').toLowerCase().includes(appliedFilters.code.toLowerCase())) return false
      if (appliedFilters.name && !String(node.name || '').toLowerCase().includes(appliedFilters.name.toLowerCase())) return false
      if (appliedFilters.aliases && !String(node.aliases || '').toLowerCase().includes(appliedFilters.aliases.toLowerCase())) return false
      if (appliedFilters.location && !String(node.location || '').toLowerCase().includes(appliedFilters.location.toLowerCase())) return false
      if (appliedFilters.category && String(node.category || '') !== appliedFilters.category) return false
      if (appliedFilters.status !== undefined && appliedFilters.status !== '' && String(node.status || '') !== String(appliedFilters.status)) return false
      if (appliedFilters.partType !== undefined && appliedFilters.partType !== '' && String(node.partType || '') !== String(appliedFilters.partType)) return false
      if (appliedFilters.manufacturerName && !String(node.manufacturerName || '').toLowerCase().includes(appliedFilters.manufacturerName.toLowerCase())) return false
      return true
    }

    const matchedIds = new Set()
    const markMatches = (list) => { for (const n of list) { if (checkMatch(n)) matchedIds.add(String(n.id)); if (n.children) markMatches(n.children) } }
    markMatches(nodes)

    const shouldKeep = (node) => {
      if (node.nodeType !== 'folder' && matchedIds.has(String(node.id))) return true
      if (node.children) { for (const c of node.children) { if (shouldKeep(c)) return true } }
      return false
    }

    const newExpandedMap = {}; let matchCount = 0
    const walk = (list, insideMatchedBranch = false) => {
      const result = []
      for (const node of list) {
        const selfMatch = matchedIds.has(String(node.id))
        const isFolder = node.nodeType === 'folder'
        if (!isFolder && !selfMatch && !insideMatchedBranch && !shouldKeep(node)) continue
        if (isFolder && !shouldKeep(node)) continue
        if (selfMatch) matchCount++
        const isAncestor = !insideMatchedBranch && !selfMatch && node.children?.some(c => shouldKeep(c))
        if (isFolder || selfMatch || isAncestor) newExpandedMap[String(node.id)] = true
        result.push({ ...node, children: node.children ? walk(node.children, insideMatchedBranch || selfMatch) : [] })
      }
      return result
    }
    const result = walk(nodes)
    setSearchExpandedMap(newExpandedMap)
    return { tree: result, matchCount }
  }, [debouncedKeyword, searchField, processLocationValue, appliedFilters])

  const { filteredTreeData, matchCount } = useMemo(() => {
    const r = filterTreeNodes(treeRaw)
    return { filteredTreeData: r.tree, matchCount: r.matchCount }
  }, [filterTreeNodes, treeRaw])

  // ─── 转换为 Ant Design Tree 格式 ──────────────────────────────────────
  const antdTreeData = useMemo(() => {
    const convert = (nodes) => {
      if (!nodes || !Array.isArray(nodes)) return []
      return nodes.map(n => ({
        key: String(n.id), title: n.name,
        id: n.id, name: n.name, code: n.code, aliases: n.aliases,
        nodeType: n.nodeType, parentId: n.parentId,
        model: n.model, category: n.category, status: n.status,
        partType: n.partType, location: n.location,
        processLocation: n.processLocation, manufacturerName: n.manufacturerName,
        children: n.children ? convert(n.children) : undefined,
        isLeaf: n.nodeType === 'device' && (!n.children || n.children.length === 0),
      }))
    }
    return convert(filteredTreeData)
  }, [filteredTreeData])

  // ─── 高级筛选操作 ──────────────────────────────────────────────────────
  const applyAdvancedFilters = () => { setAppliedFilters({ ...advFilters }); setDrawerOpen(false) }
  const clearAdvancedFilters = () => {
    setAdvFilters({ code: '', name: '', aliases: '', location: '', category: undefined, status: undefined, partType: undefined, manufacturerName: '' })
    setAppliedFilters({}); setDrawerOpen(false)
  }
  const openDrawer = () => { setAdvFilters({ ...appliedFilters }); setDrawerOpen(true) }
  const updateAdvFilter = (key, value) => { setAdvFilters(prev => ({ ...prev, [key]: value })) }
  const handleResetAll = () => {
    setKeyword(''); setSearchField(''); setProcessLocationValue(null)
    setAdvFilters({ code: '', name: '', aliases: '', location: '', category: undefined, status: undefined, partType: undefined, manufacturerName: '' })
    setAppliedFilters({})
  }

  const activeFilterTags = []
  if (processLocationValue?.length > 0) activeFilterTags.push({ key: 'p', label: `工艺: ${processLocationValue.join(' / ')}` })
  if (appliedFilters.code) activeFilterTags.push({ key: 'code', label: `编号: ${appliedFilters.code}` })
  if (appliedFilters.name) activeFilterTags.push({ key: 'name', label: `名称: ${appliedFilters.name}` })
  if (appliedFilters.aliases) activeFilterTags.push({ key: 'a', label: `别名: ${appliedFilters.aliases}` })
  if (appliedFilters.location) activeFilterTags.push({ key: 'l', label: `位置: ${appliedFilters.location}` })
  if (appliedFilters.category) { const o = categoryOptions.find(x => x.value === appliedFilters.category); activeFilterTags.push({ key: 'cat', label: `类别: ${o?.label || appliedFilters.category}` }) }
  if (appliedFilters.status !== undefined && appliedFilters.status !== '') { const o = statusOptions.find(x => String(x.value) === String(appliedFilters.status)); activeFilterTags.push({ key: 's', label: `状态: ${o?.label || appliedFilters.status}` }) }
  if (appliedFilters.partType !== undefined && appliedFilters.partType !== '') { const o = partTypeOptions.find(x => String(x.value) === String(appliedFilters.partType)); activeFilterTags.push({ key: 'pt', label: `件型: ${o?.label || appliedFilters.partType}` }) }
  if (appliedFilters.manufacturerName) activeFilterTags.push({ key: 'mfr', label: `厂家: ${appliedFilters.manufacturerName}` })
  const removeFilterTag = (key) => {
    if (key === 'p') setProcessLocationValue(null)
    else setAppliedFilters(prev => { const n = { ...prev }; delete n[key]; return n })
  }

  const totalRawCount = useMemo(() => {
    let c = 0; const w = (ns) => { ns.forEach(n => { if (n.nodeType !== 'folder') c++; if (n.children) w(n.children) }) }; w(treeRaw); return c
  }, [treeRaw])

  return (
    <div style={{
      display: 'flex', height: 'calc(100vh - 112px)', background: '#fff',
      borderRadius: 8, overflow: 'hidden', border: '1px solid #e8e8e8'
    }}>
      {/* 左侧树面板 */}
      <div style={{ width: 340, minWidth: 300, borderRight: '1px solid #e8e8e8', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {/* 搜索筛选栏 */}
        <div style={{ padding: '6px 10px', borderBottom: '1px solid #f0f0f0', flexShrink: 0, background: '#fafafa' }}>
          <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
            <Input.Search placeholder="搜索编号 / 名称 / 别名 / 型号" allowClear size="small" style={{ flex: 1 }}
              value={keyword} onChange={e => setKeyword(e.target.value)} />
            <Select size="small" value={searchField} onChange={setSearchField} style={{ width: 80, flexShrink: 0 }}
              options={[{ value: '', label: '全部' }, { value: 'code', label: '编号' }, { value: 'name', label: '名称' }, { value: 'aliases', label: '别名' }, { value: 'partType', label: '件型' }]} />
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <Cascader placeholder="工艺位置" size="small" style={{ flex: 1, minWidth: 0 }} allowClear changeOnSelect
              value={processLocationValue} options={processLocationTree}
              onChange={(v) => setProcessLocationValue(v || null)} />
            <Button size="small" icon={<FilterOutlined />} onClick={openDrawer} style={{ flexShrink: 0, padding: '0 8px' }}>筛选</Button>
            {(activeFilterTags.length > 0 || keyword || processLocationValue) && (
              <Button size="small" onClick={handleResetAll} style={{ flexShrink: 0, padding: '0 8px' }}>清空</Button>
            )}
          </div>
          {activeFilterTags.length > 0 && (
            <div style={{ marginTop: 6, display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              {activeFilterTags.map(t => <Tag key={t.key} closable onClose={() => removeFilterTag(t.key)} style={{ marginRight: 0, fontSize: 12 }}>{t.label}</Tag>)}
            </div>
          )}
        </div>

        {/* 树工具栏（对齐 CategoryTreePanel） */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '4px 10px', borderBottom: '1px solid #f0f0f0', background: '#fafafa' }}>
          <span style={{ fontSize: 12, color: '#8c8c8c' }}>
            {matchCount !== undefined ? `匹配 ${matchCount} / 共 ${totalRawCount} 台` : `共 ${totalRawCount} 台`}
          </span>
          {canArchive && (
            <Dropdown menu={{ items: [{ key: 'add-root', label: '创建根级归档文件夹', icon: <FolderAddOutlined />,
              onClick: () => { setSelectedId(0); setSelectedFolderName('未归档'); setFolderAddVisible(true); setFolderAddName('') }
            }]}} trigger={['click']}>
              <PlusOutlined style={{ cursor: 'pointer', color: '#1677ff', fontSize: 14 }} />
            </Dropdown>
          )}
        </div>

        {/* 设备树（Ant Design Tree，对齐 CategoryTreePanel） */}
        {treeLoading ? (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Spin size="small" /></div>
        ) : antdTreeData.length === 0 ? (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: '#bfbfbf', padding: 48 }}>
            <FolderOutlined style={{ fontSize: 40, marginBottom: 8, opacity: 0.3 }} />
            <Text type="secondary" style={{ fontSize: 13 }}>暂无设备数据</Text>
          </div>
        ) : (
          <div ref={treeContainerRef} style={{ flex: 1, overflow: 'auto', padding: '4px 0' }}>
            <Tree
              virtual
              height={600}
              treeData={antdTreeData}
              selectedKeys={selectedId ? [String(selectedId)] : []}
              expandedKeys={mergedExpandedKeys}
              onExpand={(keys) => setInternalExpandedKeys(keys)}
              onSelect={handleTreeSelect}
              onRightClick={({ node }) => setContextMenuNode(node)}
              titleRender={renderTitle}
              showLine={{ showLeafIcon: false }}
              switcherIcon={<span style={{ width: 20, display: 'inline-block' }} />}
              blockNode
              style={{ fontSize: 13 }}
              className="equipment-tree-card"
            />
          </div>
        )}
      </div>

      {/* 右侧详情面板 */}
      <div style={{ flex: 1, overflow: 'auto', padding: 16, background: '#f0f2f5' }}>
        <Spin spinning={detailLoading}>
          {selectedFolderName ? (
            <FolderPanel
              folderId={selectedId} folderName={selectedFolderName}
              onRename={n => { setFolderRenameId(selectedId); setFolderRenameName(n) }}
              onAddSub={() => { setFolderAddVisible(true); setFolderAddName('') }}
              onDelete={() => handleDeleteFolder(selectedId)}
            />
          ) : (
            <DetailPanel detail={detail} directChildCount={directChildCount} workshops={cachedWorkshops || []}
              onEdit={handleEdit} onRefresh={handleRefresh} />
          )}
        </Spin>
      </div>

      {/* 文件夹操作弹窗 */}
      <Modal
        title={folderRenameId ? '重命名文件夹' : '新建文件夹'}
        open={folderAddVisible || !!folderRenameId}
        onOk={() => { if (folderRenameId) handleRenameFolder(); else handleCreateFolder(selectedId) }}
        onCancel={() => { setFolderAddVisible(false); setFolderRenameId(null); setFolderAddName(''); setFolderRenameName('') }}
        okText="确认" cancelText="取消"
      >
        <Input
          placeholder="输入文件夹名称"
          value={folderRenameId ? folderRenameName : folderAddName}
          onChange={e => folderRenameId ? setFolderRenameName(e.target.value) : setFolderAddName(e.target.value)}
          onPressEnter={() => { if (folderRenameId) handleRenameFolder(); else handleCreateFolder(selectedId) }}
          autoFocus
        />
      </Modal>

      {/* 编辑弹窗 */}
      {formVisible && detail && (
        <EquipmentForm open={formVisible} record={detail} workshops={cachedWorkshops || []}
          categoryOptions={categoryOptions} statusOptions={statusOptions} unitOptions={unitOptions}
          processLocationTree={processLocationTree}
          onClose={() => setFormVisible(false)}
          onSuccess={() => { setFormVisible(false); handleRefresh() }} />
      )}

      {/* 移动到归档文件夹弹窗 */}
      <Modal
        title={
          <Space>
            <InboxOutlined style={{ color: '#1677ff' }} />
            <span>移动到归档文件夹</span>
          </Space>
        }
        open={moveToFolderVisible}
        onOk={handleConfirmMove}
        onCancel={handleCancelMove}
        confirmLoading={moveLoading}
        okText="确认移动"
        cancelText="取消"
        destroyOnClose
      >
        {moveTargetDevice && (
          <div style={{ marginBottom: 16 }}>
            <div style={{ marginBottom: 8 }}>
              设备：<Text strong>{moveTargetDevice.name}</Text>
              {moveTargetDevice.childCount > 0 && (
                <Tag color="orange" style={{ marginLeft: 8 }}>
                  含 {moveTargetDevice.childCount} 个子设备
                </Tag>
              )}
            </div>
            {!moveTargetDevice.isTopLevel && (
              <div style={{ marginBottom: 8, fontSize: 12, color: '#faad14' }}>
                <ExclamationCircleOutlined style={{ marginRight: 4 }} />
                该设备是子设备，将移动其根设备及整个设备组
              </div>
            )}
          </div>
        )}
        <div style={{ marginBottom: 8, fontWeight: 500 }}>选择目标归档文件夹：</div>
        <TreeSelect
          style={{ width: '100%' }}
          value={selectedTargetFolderId}
          dropdownStyle={{ maxHeight: 400, overflow: 'auto' }}
          treeData={archiveFolderTree}
          placeholder="请选择归档文件夹（留空则移出归档）"
          treeDefaultExpandAll
          allowClear
          onChange={setSelectedTargetFolderId}
        />
        <div style={{ marginTop: 8, fontSize: 12, color: '#8c8c8c' }}>
          留空表示将设备移出归档文件夹，回到「未归档」
        </div>
      </Modal>

      {/* 高级筛选 Drawer */}
      <Drawer title="高级筛选" placement="right" width={360} open={drawerOpen} onClose={() => setDrawerOpen(false)}
        footer={<Space><Button type="primary" onClick={applyAdvancedFilters}>应用筛选</Button><Button onClick={clearAdvancedFilters}>清空条件</Button></Space>}>
        <Space direction="vertical" size={16} style={{ width: '100%' }}>
          <div><div style={{ marginBottom: 8, fontWeight: 500 }}>编号包含</div><Input value={advFilters.code} onChange={e => updateAdvFilter('code', e.target.value)} /></div>
          <div><div style={{ marginBottom: 8, fontWeight: 500 }}>名称包含</div><Input value={advFilters.name} onChange={e => updateAdvFilter('name', e.target.value)} /></div>
          <div><div style={{ marginBottom: 8, fontWeight: 500 }}>别名包含</div><Input value={advFilters.aliases} onChange={e => updateAdvFilter('aliases', e.target.value)} /></div>
          <div><div style={{ marginBottom: 8, fontWeight: 500 }}>位置包含</div><Input value={advFilters.location} onChange={e => updateAdvFilter('location', e.target.value)} /></div>
          <div><div style={{ marginBottom: 8, fontWeight: 500 }}>类别</div><Select allowClear style={{ width: '100%' }} value={advFilters.category} onChange={v => updateAdvFilter('category', v)} options={categoryOptions} /></div>
          <div><div style={{ marginBottom: 8, fontWeight: 500 }}>状态</div><Select allowClear style={{ width: '100%' }} value={advFilters.status} onChange={v => updateAdvFilter('status', v)} options={statusOptions} /></div>
          <div><div style={{ marginBottom: 8, fontWeight: 500 }}>件型</div><Select allowClear style={{ width: '100%' }} value={advFilters.partType} onChange={v => updateAdvFilter('partType', v)} options={partTypeOptions} /></div>
          <div><div style={{ marginBottom: 8, fontWeight: 500 }}>制造厂家</div><Input value={advFilters.manufacturerName} onChange={e => updateAdvFilter('manufacturerName', e.target.value)} /></div>
        </Space>
      </Drawer>

      {/* 批量添加设备到归档文件夹 */}
      <Modal
        title={<span><InboxOutlined style={{ color: '#1677ff', marginRight: 8 }} />添加设备到「{batchAddFolder?.title}」</span>}
        open={batchAddVisible}
        onCancel={() => { setBatchAddVisible(false); setBatchAddFolder(null); setSelectedDeviceIds([]) }}
        width={700}
        footer={
          <Space>
            <Button onClick={() => { setBatchAddVisible(false); setBatchAddFolder(null); setSelectedDeviceIds([]) }}>取消</Button>
            <Button type="primary" loading={batchAddLoading} disabled={selectedDeviceIds.length === 0}
              onClick={handleBatchAdd}>
              添加选中设备 ({selectedDeviceIds.length})
            </Button>
          </Space>
        }
        destroyOnClose
      >
        <Input.Search
          placeholder="搜索编号 / 名称 / 别名"
          allowClear
          style={{ marginBottom: 12 }}
          value={deviceListKeyword}
          onChange={e => setDeviceListKeyword(e.target.value)}
          onSearch={(val) => { setDeviceListPage(1); setDeviceSearchTrigger(n => n + 1); setDeviceListKeyword(val) }}
        />
        <Table
          rowKey="id"
          size="small"
          loading={deviceListLoading}
          dataSource={deviceListData}
          columns={[
            { title: '编号', dataIndex: 'code', width: 120, ellipsis: true },
            { title: '名称', dataIndex: 'name', width: 180, ellipsis: true },
            { title: '别名', dataIndex: 'aliases', width: 100, ellipsis: true, render: v => v || '-' },
            { title: '类别', dataIndex: 'category', width: 80, render: v => v || '-' },
          ]}
          rowSelection={{
            type: 'checkbox',
            selectedRowKeys: selectedDeviceIds,
            onChange: (keys) => setSelectedDeviceIds(keys),
          }}
          pagination={{
            current: deviceListPage,
            pageSize: deviceListPageSize,
            total: deviceListTotal,
            showSizeChanger: true,
            showTotal: t => `共 ${t} 条`,
            pageSizeOptions: ['10', '20', '50'],
            onChange: (p, ps) => { setDeviceListPage(p); setDeviceListPageSize(ps) },
          }}
          scroll={{ y: 350 }}
        />
      </Modal>
    </div>
  )
}
