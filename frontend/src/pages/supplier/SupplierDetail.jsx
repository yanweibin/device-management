import React, { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import {
  Card, Descriptions, Table, Button, Tabs, Spin, Empty,
  Typography, Row, Col, Statistic, Space, Tag, Tooltip, App, Modal, Divider
} from 'antd'
import {
  ArrowLeftOutlined, EditOutlined, DeleteOutlined,
  TeamOutlined, UserOutlined, PhoneOutlined, IdcardOutlined,
  CalendarOutlined
} from '@ant-design/icons'
import { supplierApi } from '../../api'
import SupplierForm from './SupplierForm'
import { useAuth } from '../../contexts/AuthContext'

const { Title, Text } = Typography

export default function SupplierDetail() {
  const { hasPermission } = useAuth()
  const canUpdate = hasPermission('supplier:update')
  const canDelete = hasPermission('supplier:delete')
  const { id } = useParams()
  const navigate = useNavigate()
  const { message } = App.useApp()
  const [detail, setDetail] = useState(null)
  const [loading, setLoading] = useState(true)
  const [formVisible, setFormVisible] = useState(false)

  const load = () => {
    setLoading(true)
    supplierApi.get(id)
      .then(res => {
        setDetail(res.data)
      })
      .catch(() => {
        message.error('加载合作单位详情失败')
      })
      .finally(() => setLoading(false))
  }

  useEffect(() => { load() }, [id])

  const handleDelete = () => {
    Modal.confirm({
      title: '确认删除该合作单位？',
      content: '删除后不可恢复，请谨慎操作。',
      okType: 'danger',
      okText: '确认删除',
      cancelText: '取消',
      onOk: async () => {
        await supplierApi.delete(id)
        message.success('删除成功')
        navigate('/supplier')
      }
    })
  }

  if (loading) return <Spin style={{ margin: '80px auto', display: 'block' }} />
  if (!detail) return <Empty description="合作单位不存在" style={{ marginTop: 80 }} />

  const contacts = detail.contacts || []

  // 联系人表格列
  const contactColumns = [
    {
      title: '序号',
      width: 55,
      render: (_, __, index) => <span style={{ color: '#888' }}>{index + 1}</span>
    },
    {
      title: '姓名',
      dataIndex: 'name',
      width: 120,
      render: v => v
        ? <span style={{ fontWeight: 500 }}><UserOutlined style={{ marginRight: 6, color: '#1677ff' }} />{v}</span>
        : <span style={{ color: '#ccc' }}>-</span>
    },
    {
      title: '联系电话',
      dataIndex: 'phone',
      width: 160,
      render: v => v
        ? <span style={{ color: '#1677ff' }}><PhoneOutlined style={{ marginRight: 6 }} />{v}</span>
        : <span style={{ color: '#ccc' }}>-</span>
    },
    {
      title: '身份证号',
      dataIndex: 'idCard',
      render: v => v
        ? <span style={{ fontFamily: 'monospace', letterSpacing: 1 }}>
            <IdcardOutlined style={{ marginRight: 6, color: '#52c41a' }} />{v}
          </span>
        : <span style={{ color: '#ccc' }}>未填写</span>
    }
  ]

  const tabItems = [
    {
      key: 'info',
      label: <span><TeamOutlined style={{ marginRight: 4 }} />基本信息</span>,
      children: (
        <Descriptions
          bordered
          column={{ xs: 1, sm: 2 }}
          size="small"
          style={{ marginTop: 8 }}
        >
          <Descriptions.Item label="单位名称" span={2}>
            <span style={{ fontWeight: 600, fontSize: 15 }}>{detail.name || '-'}</span>
          </Descriptions.Item>
          <Descriptions.Item label="联系人数量">
            <Tag color="blue">{contacts.length} 人</Tag>
          </Descriptions.Item>
          <Descriptions.Item label="最后编辑时间" span={2}>
            {detail.updatedAt
              ? String(detail.updatedAt).replace('T', ' ').slice(0, 19)
              : '-'}
          </Descriptions.Item>
          <Descriptions.Item label="备注" span={2}>
            {detail.remark || <span style={{ color: '#ccc' }}>暂无备注</span>}
          </Descriptions.Item>
        </Descriptions>
      )
    },
    {
      key: 'contacts',
      label: (
        <span>
          <UserOutlined style={{ marginRight: 4 }} />
          联系人
          <span style={{
            marginLeft: 6, background: '#f0f0f0', borderRadius: 10,
            padding: '0 7px', fontSize: 12, color: '#666'
          }}>
            {contacts.length}
          </span>
        </span>
      ),
      children: (
        <div style={{ marginTop: 8 }}>
          {contacts.length > 0 ? (
            <Table
              rowKey={(r, i) => r.id ?? i}
              columns={contactColumns}
              dataSource={contacts}
              pagination={false}
              size="small"
              bordered
            />
          ) : (
            <Empty description="暂无联系人信息" />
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
        <TeamOutlined style={{ fontSize: 20, color: '#1677ff' }} />
        <Title level={4} style={{ margin: 0, flex: 1, minWidth: 0 }}>
          {detail.name || '合作单位详情'}
        </Title>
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
              title="单位名称"
              value={detail.name || '-'}
              valueStyle={{ color: '#1677ff', fontSize: 16 }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card size="small" style={{ borderRadius: 8 }}>
            <Statistic
              title="联系人数量"
              value={contacts.length}
              suffix="人"
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card size="small" style={{ borderRadius: 8 }}>
            <Statistic
              title="最后编辑时间"
              value={detail.updatedAt ? String(detail.updatedAt).slice(0, 10) : '-'}
              valueStyle={{ color: '#888', fontSize: 16 }}
            />
          </Card>
        </Col>
      </Row>

      {/* 详情 Tab 卡片 */}
      <Card style={{ borderRadius: 8 }}>
        <Tabs items={tabItems} defaultActiveKey="info" />
      </Card>

      {/* 编辑弹窗 */}
      <SupplierForm
        open={formVisible}
        record={detail}
        onClose={() => setFormVisible(false)}
        onSuccess={() => {
          setFormVisible(false)
          load()
        }}
      />
    </div>
  )
}
