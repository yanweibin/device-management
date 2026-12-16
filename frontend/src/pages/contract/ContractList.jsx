import React, { useEffect, useState, useCallback } from 'react'
import {
  Table, Button, Space, Input, Typography,
  Tag, Tooltip, Modal, Spin, App
} from 'antd'
import {
  PlusOutlined, SearchOutlined, EditOutlined, DeleteOutlined,
  FileTextOutlined, EyeOutlined, DownloadOutlined
} from '@ant-design/icons'
import { useNavigate } from 'react-router-dom'
import { contractApi } from '../../api'
import { useFieldOptions } from '../../contexts/FieldOptionContext'
import { useAuth } from '../../contexts/AuthContext'
import ContractForm from './ContractForm'

const { Title } = Typography

export default function ContractList() {
  const { message } = App.useApp()
  const navigate = useNavigate()
  const { hasPermission } = useAuth()
  const canCreate = hasPermission('contract:create')
  const canUpdate = hasPermission('contract:update')
  const canDelete = hasPermission('contract:delete')
  const canExport = hasPermission('contract:export')
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState([])
  const [keyword, setKeyword] = useState('')
  const [formVisible, setFormVisible] = useState(false)
  const [editRecord, setEditRecord] = useState(null)
  const [formLoading, setFormLoading] = useState(false)
  
  // 字段库选项
  const [typeOptions, setTypeOptions] = useState([])
  const [completionStatusOptions, setCompletionStatusOptions] = useState([])

  const loadData = useCallback(() => {
    setLoading(true)
    contractApi.list(keyword).then(res => {
      setData(res.data || [])
    }).finally(() => setLoading(false))
  }, [keyword])

  useEffect(() => { loadData() }, [loadData])

  // 字段库选项（从全局缓存读取）
  const { getOptions } = useFieldOptions()
  useEffect(() => {
    setTypeOptions(getOptions('contract.type'))
    setCompletionStatusOptions(getOptions('contract.completion_status'))
  }, [getOptions])

  const handleDelete = (id) => {
    Modal.confirm({
      title: '确认删除该合同记录？',
      content: '删除后不可恢复，合同明细和附件将一并删除，请谨慎操作。',
      okType: 'danger',
      okText: '确认删除',
      cancelText: '取消',
      onOk: async () => {
        await contractApi.delete(id)
        message.success('删除成功')
        loadData()
      }
    })
  }

  // 新增：直接打开表单
  const handleOpenForm = (record = null) => {
    setEditRecord(record)
    setFormVisible(true)
  }

  // 编辑：先调用 detail 接口获取完整数据
  const handleEdit = async (record) => {
    setFormLoading(true)
    try {
      const res = await contractApi.detail(record.id)
      const data = res.data
      // 将后端返回的结构整合为前端易用的格式（与 ContractDetail 保持一致）
      const contract = data.contract || {}
      const items = data.items || []
      const attachments = data.attachments || []
      setEditRecord({ ...contract, items, attachments })
      setFormVisible(true)
    } catch (err) {
      message.error('加载合同详情失败')
    } finally {
      setFormLoading(false)
    }
  }

  const handleFormSuccess = () => {
    setFormVisible(false)
    loadData()
  }

  const columns = [
    {
      title: '合同号',
      dataIndex: 'contractNo',
      width: 160,
      render: (text, record) => (
        <a
          style={{ fontWeight: 600, color: '#1677ff' }}
          onClick={() => navigate(`/contract/${record.id}`)}
        >
          {text}
        </a>
      )
    },
    {
      title: '项目名称',
      dataIndex: 'projectName',
      ellipsis: true,
    },
    {
      title: '检修内容',
      dataIndex: 'repairContent',
      ellipsis: true,
      render: v => v || <span style={{ color: '#ccc' }}>-</span>
    },
    {
      title: '签订单位',
      dataIndex: 'signUnit',
      width: 180,
      ellipsis: true,
      render: v => v || <span style={{ color: '#ccc' }}>-</span>
    },
    {
      title: '合同类型',
      dataIndex: 'type',
      width: 110,
      render: v => {
        const option = typeOptions.find(opt => opt.value === v)
        const label = option ? option.label : v
        return label ? <Tag>{label}</Tag> : <span style={{ color: '#ccc' }}>-</span>
      }
    },
    {
      title: '合同总价（万元）',
      dataIndex: 'amount',
      width: 140,
      align: 'right',
      render: v => v != null
        ? <span style={{ color: '#fa8c16', fontWeight: 500 }}>¥ {(Number(v) / 10000).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}</span>
        : <span style={{ color: '#ccc' }}>-</span>
    },
    {
      title: '签订日期',
      dataIndex: 'signDate',
      width: 110,
      render: v => v || <span style={{ color: '#ccc' }}>-</span>
    },
    {
      title: '状态',
      dataIndex: 'isCompleted',
      width: 90,
      render: v => {
        const option = completionStatusOptions.find(opt => opt.value === v)
        const label = option ? option.label : (v || '-')
        let color = 'default'
        if (v === '已完成') color = 'success'
        else if (v === '执行中' || v === '进行中') color = 'processing'
        else if (v === '待执行') color = 'warning'
        else if (v === true || v === 'true' || v === 1) color = 'success'
        else if (v === false || v === 'false' || v === 0) color = 'processing'
        return <Tag color={color}>{label || '-'}</Tag>
      }
    },
    {
      title: '操作',
      width: 120,
      fixed: 'right',
      render: (_, record) => (
        <Space size={4}>
          <Tooltip title="查看详情">
            <Button size="small" type="text" icon={<EyeOutlined />}
              onClick={() => navigate(`/contract/${record.id}`)} />
          </Tooltip>
          {canUpdate && (
            <Tooltip title="编辑">
              <Button size="small" type="text" icon={<EditOutlined />}
                onClick={() => handleEdit(record)} />
            </Tooltip>
          )}
          {canDelete && (
            <Tooltip title="删除">
              <Button size="small" type="text" danger icon={<DeleteOutlined />}
                onClick={() => handleDelete(record.id)} />
            </Tooltip>
          )}
        </Space>
      )
    }
  ]

  return (
    <div className="page-container">
      <div style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
        <FileTextOutlined style={{ fontSize: 20, color: '#1677ff' }} />
        <Title level={4} style={{ margin: 0 }}>合同管理</Title>
      </div>

      <div className="search-bar">
        <Input
          placeholder="搜索合同号 / 项目名称"
          prefix={<SearchOutlined />}
          style={{ width: 280 }}
          value={keyword}
          onChange={e => setKeyword(e.target.value)}
          allowClear
        />
        <div style={{ flex: 1 }} />
        {canCreate && (
          <Button type="primary" icon={<PlusOutlined />}
            onClick={() => handleOpenForm(null)}>
            新增合同
          </Button>
        )}
        {canExport && (
          <Button icon={<DownloadOutlined />} onClick={() => {
            const kw = keyword?.trim() || null
            const params = new URLSearchParams()
            if (kw) params.set('keyword', kw)
            window.open(`/api/contract/export?${params.toString()}`)
          }}>导出</Button>
        )}
      </div>

      <div className="table-card">
        <div style={{ marginBottom: 12, color: '#666', fontSize: 13 }}>
          共 <b>{data.length}</b> 条合同记录
        </div>
        <Table
          rowKey="id"
          columns={columns}
          dataSource={data}
          loading={loading}
          scroll={{ x: 1200 }}
          pagination={{
            showSizeChanger: true,
            showQuickJumper: true,
            showTotal: t => `共 ${t} 条`,
            defaultPageSize: 20
          }}
        />
      </div>

      {/* 加载中遮罩 */}
      {formLoading && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(255,255,255,0.7)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000
        }}>
          <Spin size="large" />
        </div>
      )}

      <ContractForm
        open={formVisible}
        record={editRecord}
        typeOptions={typeOptions}
        completionStatusOptions={completionStatusOptions}
        onClose={() => setFormVisible(false)}
        onSuccess={handleFormSuccess}
      />
    </div>
  )
}
