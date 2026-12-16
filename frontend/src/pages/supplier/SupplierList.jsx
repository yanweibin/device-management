import React, { useEffect, useState, useCallback } from 'react'
import {
  Table, Button, Space, Input, message, Typography, Tooltip
} from 'antd'
import {
  PlusOutlined, SearchOutlined, EditOutlined, DeleteOutlined,
  TeamOutlined, EyeOutlined, DownOutlined, UpOutlined
} from '@ant-design/icons'
import { useNavigate } from 'react-router-dom'
import { Modal } from 'antd'
import { supplierApi } from '../../api'
import SupplierForm from './SupplierForm'
import { useAuth } from '../../contexts/AuthContext'

const { Title, Text } = Typography

/** 联系人折叠展示组件 */
function ContactList({ contacts }) {
  const [expanded, setExpanded] = useState(false)

  if (!contacts || contacts.length === 0) {
    return <span style={{ color: '#ccc' }}>-</span>
  }

  const hiddenCount = contacts.length - 2
  const hasHidden = hiddenCount > 0

  return (
    <div style={{ lineHeight: '1.7' }}>
      {/* 前2个固定可见 */}
      {contacts.slice(0, 2).map((contact, index) => (
        <div key={index}>
          {contact.name ? (
            <>
              <span>{contact.name}</span>
              {contact.phone && (
                <span style={{ marginLeft: 8, color: '#1677ff', fontSize: 12 }}>
                  {contact.phone}
                </span>
              )}
            </>
          ) : (
            <span style={{ color: '#ccc' }}>-</span>
          )}
        </div>
      ))}

      {/* 折叠区域：CSS max-height 动画 */}
      <div
        style={{
          maxHeight: expanded ? (hiddenCount * 26 + 8) : 0,
          opacity: expanded ? 1 : 0,
          overflow: 'hidden',
          transition: 'max-height 0.3s ease, opacity 0.25s ease',
        }}
      >
        {contacts.slice(2).map((contact, index) => (
          <div key={index + 2}>
            {contact.name ? (
              <>
                <span>{contact.name}</span>
                {contact.phone && (
                  <span style={{ marginLeft: 8, color: '#1677ff', fontSize: 12 }}>
                    {contact.phone}
                  </span>
                )}
              </>
            ) : (
              <span style={{ color: '#ccc' }}>-</span>
            )}
          </div>
        ))}
      </div>

      {/* 展开/收起按钮 */}
      {hasHidden && (
        <Text
          type="secondary"
          style={{
            cursor: 'pointer', fontSize: 12, userSelect: 'none',
            transition: 'color 0.2s',
          }}
          onClick={() => setExpanded(!expanded)}
          onMouseEnter={e => e.currentTarget.style.color = '#1677ff'}
          onMouseLeave={e => e.currentTarget.style.color = ''}
        >
          {expanded ? (
            <><UpOutlined style={{ marginRight: 2 }} />收起</>
          ) : (
            <><DownOutlined style={{ marginRight: 2 }} />还有 {hiddenCount} 个联系人</>
          )}
        </Text>
      )}
    </div>
  )
}

export default function SupplierList() {
  const { hasPermission } = useAuth()
  const canCreate = hasPermission('supplier:create')
  const canUpdate = hasPermission('supplier:update')
  const canDelete = hasPermission('supplier:delete')
  const navigate = useNavigate()
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState([])
  const [keyword, setKeyword] = useState('')
  const [formVisible, setFormVisible] = useState(false)
  const [editRecord, setEditRecord] = useState(null)

  const loadData = useCallback(() => {
    setLoading(true)
    supplierApi.list().then(res => {
      const list = res.data || []
      const filtered = keyword
        ? list.filter(item => {
            if (item.name?.includes(keyword)) return true
            if (item.contacts?.some(c =>
              c.name?.includes(keyword) || c.phone?.includes(keyword)
            )) return true
            // 兼容旧格式
            if (item.contactPerson?.includes(keyword) || item.phone?.includes(keyword)) return true
            return false
          })
        : list
      setData(filtered)
    }).finally(() => setLoading(false))
  }, [keyword])

  useEffect(() => { loadData() }, [loadData])

  const handleDelete = (id) => {
    Modal.confirm({
      title: '确认删除该合作单位？',
      content: '删除后不可恢复，请谨慎操作。',
      okType: 'danger',
      okText: '确认删除',
      cancelText: '取消',
      onOk: async () => {
        await supplierApi.delete(id)
        message.success('删除成功')
        loadData()
      }
    })
  }

  // 打开编辑弹窗——先拉完整详情（含 contacts）
  const handleEdit = (record) => {
    supplierApi.get(record.id).then(res => {
      setEditRecord(res.data)
      setFormVisible(true)
    }).catch(() => {
      message.error('加载合作单位信息失败')
    })
  }

  const columns = [
    {
      title: '序号',
      width: 60,
      render: (_, __, index) => index + 1
    },
    {
      title: '单位名称',
      dataIndex: 'name',
      ellipsis: true,
      render: (text, record) => (
        <a
          style={{ fontWeight: 500, color: '#1677ff' }}
          onClick={() => navigate(`/supplier/${record.id}`)}
        >
          {text}
        </a>
      )
    },
    {
      title: '联系人/电话',
      key: 'contacts',
      width: 240,
      render: (_, record) => {
        // 新格式：contacts 数组
        if (record.contacts && record.contacts.length > 0) {
          return <ContactList contacts={record.contacts} />
        }
        // 兼容旧格式
        if (record.contactPerson || record.phone) {
          return (
            <div>
              <div>{record.contactPerson}</div>
              {record.contactPerson2 && <div>{record.contactPerson2}</div>}
              {record.phone && <div style={{ color: '#1677ff' }}>{record.phone}</div>}
            </div>
          )
        }
        return <span style={{ color: '#ccc' }}>-</span>
      }
    },
    {
      title: '联系人数',
      key: 'contactCount',
      width: 90,
      align: 'center',
      render: (_, record) => {
        const count = record.contacts?.length ?? 0
        return count > 0
          ? <span style={{ color: '#1677ff', fontWeight: 500 }}>{count} 人</span>
          : <span style={{ color: '#ccc' }}>-</span>
      }
    },
    {
      title: '备注',
      dataIndex: 'remark',
      ellipsis: true,
      render: v => v || <span style={{ color: '#ccc' }}>-</span>
    },
    {
      title: '最后编辑时间',
      dataIndex: 'updatedAt',
      width: 140,
      render: v => v ? String(v).slice(0, 16).replace('T', ' ') : <span style={{ color: '#ccc' }}>-</span>
    },
    {
      title: '操作',
      width: 120,
      fixed: 'right',
      render: (_, record) => (
        <Space size={4}>
          <Tooltip title="查看详情">
            <Button size="small" type="text" icon={<EyeOutlined />}
              onClick={() => navigate(`/supplier/${record.id}`)} />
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
        <TeamOutlined style={{ fontSize: 20, color: '#1677ff' }} />
        <Title level={4} style={{ margin: 0 }}>合作单位管理</Title>
      </div>

      <div className="search-bar">
        <Input
          placeholder="搜索单位名称 / 联系人 / 电话"
          prefix={<SearchOutlined />}
          style={{ width: 280 }}
          value={keyword}
          onChange={e => setKeyword(e.target.value)}
          allowClear
        />
        <div style={{ flex: 1 }} />
        {canCreate && (
          <Button type="primary" icon={<PlusOutlined />}
            onClick={() => { setEditRecord(null); setFormVisible(true) }}>
            新增合作单位
          </Button>
        )}
      </div>

      <div className="table-card">
        <div style={{ marginBottom: 12, color: '#666', fontSize: 13 }}>
          共 <b>{data.length}</b> 家合作单位
        </div>
        <Table
          rowKey="id"
          columns={columns}
          dataSource={data}
          loading={loading}
          scroll={{ x: 900 }}
          pagination={{
            showSizeChanger: true,
            showQuickJumper: true,
            showTotal: t => `共 ${t} 条`,
            defaultPageSize: 20
          }}
        />
      </div>

      <SupplierForm
        open={formVisible}
        record={editRecord}
        onClose={() => setFormVisible(false)}
        onSuccess={() => {
          setFormVisible(false)
          loadData()
        }}
      />
    </div>
  )
}
