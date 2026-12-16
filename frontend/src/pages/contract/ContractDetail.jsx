import React, { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  Card, Descriptions, Tag, Table, Button, Tabs, Spin, Empty,
  Typography, Row, Col, Statistic, Divider, Space, Tooltip, message, Modal, Input
} from 'antd'
import {
  ArrowLeftOutlined, EditOutlined, DeleteOutlined,
  FileTextOutlined, PaperClipOutlined, UnorderedListOutlined,
  DownloadOutlined, FilePdfOutlined,
  FileWordOutlined, FileExcelOutlined, FileImageOutlined, FileOutlined,
  FormOutlined, EyeOutlined
} from '@ant-design/icons'
import { contractApi } from '../../api'
import { useFieldOptions } from '../../contexts/FieldOptionContext'
import ContractForm from './ContractForm'
import FilePreviewModal from '../../components/FilePreviewModal'
import { useAuth } from '../../contexts/AuthContext'

const { Title, Text } = Typography

// 根据文件名获取图标
function getFileIcon(fileName) {
  if (!fileName) return <FileOutlined />
  const ext = fileName.split('.').pop()?.toLowerCase()
  if (['jpg', 'jpeg', 'png', 'gif', 'bmp'].includes(ext)) return <FileImageOutlined style={{ color: '#52c41a' }} />
  if (['doc', 'docx'].includes(ext)) return <FileWordOutlined style={{ color: '#1677ff' }} />
  if (['xls', 'xlsx'].includes(ext)) return <FileExcelOutlined style={{ color: '#389e0d' }} />
  if (ext === 'pdf') return <FilePdfOutlined style={{ color: '#ff4d4f' }} />
  return <FileOutlined style={{ color: '#888' }} />
}

// 格式化文件大小
function formatFileSize(bytes) {
  if (!bytes) return '-'
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB'
  return (bytes / 1024 / 1024).toFixed(1) + ' MB'
}

const CONTRACT_TYPE_COLOR = {
  '合作抢修合同': 'red',
  '合作检修合同': 'orange',
  '内部检修合同': 'blue',
  '技改合同': 'purple',
  '设备采购合同': 'cyan',
}

export default function ContractDetail() {
  const { hasPermission } = useAuth()
  const canUpdate = hasPermission('contract:update')
  const canDelete = hasPermission('contract:delete')
  const { id } = useParams()
  const navigate = useNavigate()
  const [detail, setDetail] = useState(null)
  const [loading, setLoading] = useState(true)
  const [formVisible, setFormVisible] = useState(false)

  // 字段库选项（从全局缓存同步读取，避免 useEffect 依赖循环）
  const { getOptions } = useFieldOptions()
  const typeOptions = getOptions('contract.type')
  const completionStatusOptions = getOptions('contract.completion_status')
  
  // 重命名弹窗状态
  const [renameModalOpen, setRenameModalOpen] = useState(false)
  const [renameTarget, setRenameTarget] = useState(null)
  const [newFileName, setNewFileName] = useState('')

  // 附件预览
  const [previewModal, setPreviewModal] = useState({ open: false, attachment: null })

  const load = () => {
    setLoading(true)
    contractApi.detail(id)
      .then(res => {
        const data = res.data
        // 将后端返回的结构整合为前端易用的格式
        const contract = data.contract || {}
        const items = data.items || []
        const attachments = data.attachments || []
        setDetail({ ...contract, items, attachments })
      })
      .catch(() => {
        message.error('加载合同详情失败')
      })
      .finally(() => setLoading(false))
  }

  useEffect(() => { load() }, [id])

  const handleDelete = () => {
    Modal.confirm({
      title: '确认删除该合同？',
      content: '删除后不可恢复，合同明细和附件将一并删除，请谨慎操作。',
      okType: 'danger',
      okText: '确认删除',
      cancelText: '取消',
      onOk: async () => {
        await contractApi.delete(id)
        message.success('删除成功')
        navigate('/contract')
      }
    })
  }

  if (loading) return <Spin style={{ margin: '80px auto', display: 'block' }} />
  if (!detail) return <Empty description="合同不存在" style={{ marginTop: 80 }} />

  const isCompleted = detail.isCompleted
  const completionStatusLabel = completionStatusOptions.find(opt => opt.value === isCompleted)?.label || isCompleted || '-'
  const totalAmount = detail.amount != null ? detail.amount / 10000 : 0

  // 项目明细表格列
  const itemColumns = [
    {
      title: '序号',
      width: 55,
      render: (_, __, index) => (
        <span style={{ color: '#888' }}>{index + 1}</span>
      )
    },
    {
      title: '项目/设备名称',
      dataIndex: 'projectName',
      ellipsis: true,
      render: v => v || <span style={{ color: '#ccc' }}>-</span>
    },
    {
      title: '数量',
      dataIndex: 'quantity',
      width: 90,
      align: 'right',
      render: v => v != null ? <span>{Number(v)}</span> : <span style={{ color: '#ccc' }}>-</span>
    },
    {
      title: '单位',
      dataIndex: 'unit',
      width: 70,
      render: v => v || <span style={{ color: '#ccc' }}>-</span>
    },
    {
      title: '单价（万元）',
      dataIndex: 'unitPrice',
      width: 120,
      align: 'right',
      render: v => v != null
        ? <span>¥ {(Number(v) / 10000).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}</span>
        : <span style={{ color: '#ccc' }}>-</span>
    },
    {
      title: '项目内容',
      dataIndex: 'projectContent',
      ellipsis: { showTitle: false },
      render: v => v
        ? <Tooltip title={v} placement="topLeft"><span>{v}</span></Tooltip>
        : <span style={{ color: '#ccc' }}>-</span>
    },
    {
      title: '备注',
      dataIndex: 'remark',
      ellipsis: { showTitle: false },
      render: v => v
        ? <Tooltip title={v} placement="topLeft"><span>{v}</span></Tooltip>
        : <span style={{ color: '#ccc' }}>-</span>
    },
    {
      title: '小计（万元）',
      dataIndex: 'amount',
      width: 140,
      align: 'right',
      render: v => v != null
        ? <span style={{ color: '#fa8c16', fontWeight: 600 }}>
            ¥ {(Number(v) / 10000).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
          </span>
        : <span style={{ color: '#ccc' }}>-</span>
    },
  ]

  // 附件类别标签
  const getCategoryTag = (category) => {
    if (category === 'technical') {
      return <Tag color="blue">技术文档</Tag>
    }
    return <Tag color="green">合同</Tag>
  }

  // 打开重命名弹窗
  const openRenameModal = (record) => {
    setRenameTarget(record)
    setNewFileName(record.fileName || '')
    setRenameModalOpen(true)
  }

  // 处理重命名
  const handleRename = async () => {
    if (!newFileName || !newFileName.trim()) {
      message.error('文件名不能为空')
      return
    }
    if (!renameTarget) return
    
    try {
      await contractApi.renameAttachment(renameTarget.id, newFileName.trim())
      message.success('重命名成功')
      setRenameModalOpen(false)
      load() // 刷新数据
    } catch (err) {
      message.error('重命名失败')
    }
  }

  // 附件列表列
  const attachmentColumns = [
    {
      title: '文件名',
      dataIndex: 'fileName',
      render: (name, record) => (
        <Space>
          {getFileIcon(name)}
          <span>{name || '-'}</span>
          {getCategoryTag(record.category)}
        </Space>
      )
    },
    {
      title: '文件大小',
      dataIndex: 'fileSize',
      width: 100,
      render: v => formatFileSize(v)
    },
    {
      title: '上传时间',
      dataIndex: 'createdAt',
      width: 160,
      render: v => v ? v.replace('T', ' ').slice(0, 19) : '-'
    },
    {
      title: '操作',
      width: 160,
      render: (_, record) => (
        <Space>
          <Tooltip title="预览">
            <Button
              type="link"
              size="small"
              icon={<EyeOutlined />}
              onClick={() => setPreviewModal({ open: true, attachment: record })}
            />
          </Tooltip>
          {canUpdate && (
            <Tooltip title="重命名">
              <Button
                type="link"
                size="small"
                icon={<FormOutlined />}
                onClick={() => openRenameModal(record)}
              />
            </Tooltip>
          )}
          {record.fileUrl && (
            <Tooltip title="下载">
              <Button
                type="link"
                size="small"
                icon={<DownloadOutlined />}
                href={record.fileUrl}
                target="_blank"
              />
            </Tooltip>
          )}
        </Space>
      )
    }
  ]

  const tabItems = [
    {
      key: 'info',
      label: (
        <span><FileTextOutlined style={{ marginRight: 4 }} />基本信息</span>
      ),
      children: (
        <Descriptions
          bordered
          column={{ xs: 1, sm: 2, lg: 3 }}
          size="small"
          style={{ marginTop: 8 }}
        >
          <Descriptions.Item label="合同号" span={1}>
            <span style={{ fontWeight: 600, color: '#1677ff' }}>{detail.contractNo || '-'}</span>
          </Descriptions.Item>
          <Descriptions.Item label="项目名称" span={2}>
            {detail.projectName || '-'}
          </Descriptions.Item>
          <Descriptions.Item label="签订单位">
            {detail.signUnit || '-'}
          </Descriptions.Item>
          <Descriptions.Item label="联系人">
            {detail.contactName || '-'}
          </Descriptions.Item>
          <Descriptions.Item label="联系电话">
            {detail.contactPhone || '-'}
          </Descriptions.Item>
          <Descriptions.Item label="身份证号">
            {detail.contactIdCard || '-'}
          </Descriptions.Item>
          <Descriptions.Item label="合同类型">
            {detail.type
              ? <Tag color={CONTRACT_TYPE_COLOR[detail.type] || 'default'}>{detail.type}</Tag>
              : '-'}
          </Descriptions.Item>
          <Descriptions.Item label="签订日期">
            {detail.signDate || '-'}
          </Descriptions.Item>
          <Descriptions.Item label="合同状态">
            {isCompleted
              ? <Tag color="blue">{completionStatusLabel}</Tag>
              : <Tag color="default">-</Tag>}
          </Descriptions.Item>
          <Descriptions.Item label="合同总价（万元）" span={2}>
            <span style={{ fontSize: 16, fontWeight: 600, color: '#fa8c16' }}>
              ¥ {Number(totalAmount).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
            </span>
          </Descriptions.Item>
          <Descriptions.Item label="检修内容" span={3}>
            {detail.repairContent || <span style={{ color: '#ccc' }}>暂无</span>}
          </Descriptions.Item>
          <Descriptions.Item label="备注" span={3}>
            {detail.remark || <span style={{ color: '#ccc' }}>暂无备注</span>}
          </Descriptions.Item>
          <Descriptions.Item label="创建时间">
            {detail.createdAt ? String(detail.createdAt).replace('T', ' ').slice(0, 19) : '-'}
          </Descriptions.Item>
          <Descriptions.Item label="最后更新" span={2}>
            {detail.updatedAt ? String(detail.updatedAt).replace('T', ' ').slice(0, 19) : '-'}
          </Descriptions.Item>
        </Descriptions>
      )
    },
    {
      key: 'items',
      label: (
        <span>
          <UnorderedListOutlined style={{ marginRight: 4 }} />
          项目明细
          <span style={{
            marginLeft: 6, background: '#f0f0f0', borderRadius: 10,
            padding: '0 7px', fontSize: 12, color: '#666'
          }}>
            {detail.items?.length || 0}
          </span>
        </span>
      ),
      children: (
        <div style={{ marginTop: 8 }}>
          {detail.items?.length > 0 ? (
            <>
              <Table
                rowKey="id"
                columns={itemColumns}
                dataSource={detail.items}
                pagination={false}
                size="small"
                bordered
                scroll={{ x: 800 }}
                summary={() => (
                  <Table.Summary.Row>
                    <Table.Summary.Cell index={0} colSpan={6} align="right">
                      <span style={{ fontWeight: 600, color: '#555' }}>合计</span>
                    </Table.Summary.Cell>
                    <Table.Summary.Cell index={6} align="right">
                      <span style={{ fontWeight: 700, color: '#fa8c16', fontSize: 15 }}>
                        ¥ {(detail.items
                          .reduce((sum, item) => sum + (Number(item.amount) || 0), 0) / 10000)
                          .toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
                      </span>
                    </Table.Summary.Cell>
                  </Table.Summary.Row>
                )}
              />
            </>
          ) : (
            <Empty description="暂无项目明细" />
          )}
        </div>
      )
    },
    {
      key: 'attachments',
      label: (
        <span>
          <PaperClipOutlined style={{ marginRight: 4 }} />
          附件
          <span style={{
            marginLeft: 6, background: '#f0f0f0', borderRadius: 10,
            padding: '0 7px', fontSize: 12, color: '#666'
          }}>
            {detail.attachments?.length || 0}
          </span>
        </span>
      ),
      children: (
        <div style={{ marginTop: 8 }}>
          {detail.attachments?.length > 0 ? (
            <Table
              rowKey="id"
              columns={attachmentColumns}
              dataSource={detail.attachments}
              pagination={false}
              size="small"
            />
          ) : (
            <Empty description="暂无附件" />
          )}
        </div>
      )
    }
  ]

  return (
    <div className="page-container">
      {/* 顶部操作栏 */}
      <div style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate(-1)}>返回</Button>
        <FileTextOutlined style={{ fontSize: 20, color: '#1677ff' }} />
        <Title level={4} style={{ margin: 0, flex: 1, minWidth: 0 }}>
          {detail.projectName || detail.contractNo || '合同详情'}
        </Title>
        {detail.type && (
          <Tag color={CONTRACT_TYPE_COLOR[detail.type] || 'default'} style={{ fontSize: 13 }}>
            {detail.type}
          </Tag>
        )}
        <Tag
          color={isCompleted ? 'blue' : 'default'}
          style={{ fontSize: 13 }}
        >
          {completionStatusLabel}
        </Tag>
        <div style={{ flex: 1 }} />
        <Space>
          {canUpdate && <Button icon={<EditOutlined />} onClick={() => setFormVisible(true)}>编辑</Button>}
          {canDelete && <Button danger icon={<DeleteOutlined />} onClick={handleDelete}>删除</Button>}
        </Space>
      </div>

      {/* 核心统计卡片 */}
      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col xs={24} sm={8}>
          <Card size="small" style={{ borderRadius: 8 }}>
            <Statistic
              title="合同号"
              value={detail.contractNo || '-'}
              valueStyle={{ color: '#1677ff', fontSize: 18 }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card size="small" style={{ borderRadius: 8 }}>
            <Statistic
              title="合同总价"
              value={totalAmount}
              precision={2}
              prefix="¥"
              valueStyle={{ color: '#fa8c16' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card size="small" style={{ borderRadius: 8 }}>
            <Statistic
              title="项目明细数"
              value={detail.items?.length || 0}
              suffix="项"
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
      </Row>

      {/* 详情 Tab 卡片 */}
      <Card style={{ borderRadius: 8 }}>
        <Tabs items={tabItems} defaultActiveKey="info" />
      </Card>

      {/* 编辑弹窗 */}
      <ContractForm
        open={formVisible}
        record={detail}
        typeOptions={typeOptions}
        completionStatusOptions={completionStatusOptions}
        onClose={() => setFormVisible(false)}
        onSuccess={() => {
          setFormVisible(false)
          load()
        }}
      />

      {/* 重命名弹窗 */}
      <Modal
        title="重命名附件"
        open={renameModalOpen}
        onOk={handleRename}
        onCancel={() => setRenameModalOpen(false)}
        okText="确认"
        cancelText="取消"
      >
        <Input
          value={newFileName}
          onChange={e => setNewFileName(e.target.value)}
          placeholder="请输入新文件名"
          style={{ marginTop: 8 }}
        />
      </Modal>

      {/* 附件预览弹窗 */}
      <FilePreviewModal
        open={previewModal.open}
        file={previewModal.attachment}
        previewUrl={previewModal.attachment?.id ? `/api/doc-view/contract/${previewModal.attachment.id}` : (previewModal.attachment?.fileUrl || '')}
        onClose={() => setPreviewModal({ open: false, attachment: null })}
      />
    </div>
  )
}
