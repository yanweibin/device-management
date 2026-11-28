import React, { useEffect, useState, useCallback } from 'react'
import { Modal, Table, Input, Select, Space, App, Tag, Typography, Spin } from 'antd'
import { SearchOutlined, ThunderboltOutlined } from '@ant-design/icons'
import { genericEquipmentApi } from '../../api'
import { useFieldOptions } from '../../contexts/FieldOptionContext'

const { Text } = Typography

/**
 * 通用设备选取弹窗
 * 用于在 EquipmentForm 中从通用设备库选取子设备
 * Phase 4: 新增智能推荐区域（按类别显示 Top 5 常用设备）
 */
export default function GenericEquipmentPickerModal({ open, onCancel, onConfirm }) {
  const { message } = App.useApp()
  const { getOptions } = useFieldOptions()
  const [loading, setLoading] = useState(false)
  const [dataSource, setDataSource] = useState([])
  const [selectedRowKeys, setSelectedRowKeys] = useState([])
  // 配件备注：{ 通用设备ID: 备注文本 }，仅选中行可填写，随确认一并提交
  const [remarks, setRemarks] = useState({})
  const [keyword, setKeyword] = useState('')
  const [category, setCategory] = useState(undefined)

  // 智能推荐
  const [recommendations, setRecommendations] = useState([])
  const [recommendLoading, setRecommendLoading] = useState(false)

  // 字段库类别选项
  const [categoryOptions, setCategoryOptions] = useState([])

  useEffect(() => {
    setCategoryOptions(getOptions('equipment.category'))
  }, [getOptions])

  // 加载通用设备列表
  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const params = { page: 1, pageSize: 200 }
      if (keyword?.trim()) params.keyword = keyword.trim()
      if (category) params.category = category
      const res = await genericEquipmentApi.page(params)
      const pageData = res.data || {}
      setDataSource(pageData.records || [])
    } catch (error) {
      console.error('加载通用设备列表失败:', error)
      message.error('加载通用设备列表失败')
    } finally {
      setLoading(false)
    }
  }, [keyword, category, message])

  // 加载智能推荐
  const loadRecommendations = useCallback(async (cat) => {
    if (!cat) {
      setRecommendations([])
      return
    }
    setRecommendLoading(true)
    try {
      const res = await genericEquipmentApi.recommend(cat, 5)
      setRecommendations(res.data || [])
    } catch (error) {
      console.error('加载推荐失败:', error)
      setRecommendations([])
    } finally {
      setRecommendLoading(false)
    }
  }, [])

  // 弹窗打开时加载数据 & 重置
  useEffect(() => {
    if (open) {
      setSelectedRowKeys([])
      setRemarks({})
      setKeyword('')
      setCategory(undefined)
      setRecommendations([])
      loadData()
    }
  }, [open, loadData])

  // 搜索条件变化时重新加载
  useEffect(() => {
    if (open) loadData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keyword, category])

  // 类别变化时加载推荐
  useEffect(() => {
    if (open && category) {
      loadRecommendations(category)
    } else if (open && !category) {
      setRecommendations([])
    }
  }, [category, open, loadRecommendations])

  const handleSearch = () => loadData()

  // 点击推荐标签：快速选取
  const handleRecommendClick = (item) => {
    if (selectedRowKeys.includes(item.id)) {
      setSelectedRowKeys(prev => prev.filter(k => k !== item.id))
    } else {
      setSelectedRowKeys(prev => [...prev, item.id])
    }
  }

  const statusOptions = [
    { value: 'active', label: '在用' },
    { value: 'archived', label: '已归档' }
  ]

  const columns = [
    {
      title: '编码',
      dataIndex: 'code',
      width: 150,
      render: (text) => <Text code>{text}</Text>
    },
    {
      title: '名称',
      dataIndex: 'name',
      width: 200,
      ellipsis: true
    },
    {
      title: '类别',
      dataIndex: 'category',
      width: 90,
      render: (text) => text ? <Tag>{text}</Tag> : '-'
    },
    {
      title: '型号',
      dataIndex: 'model',
      width: 110,
      render: (text) => text || '-'
    },
    {
      title: '规格',
      dataIndex: 'spec',
      width: 130,
      ellipsis: true,
      render: (text) => text || '-'
    },
    {
      title: '已引用数',
      dataIndex: 'referenceCount',
      width: 80,
      align: 'center',
      render: (text) => text || 0
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 70,
      render: (text) => {
        const colorMap = { active: 'green', archived: 'default' }
        const labelMap = { active: '在用', archived: '已归档' }
        return <Tag color={colorMap[text] || 'default'}>{labelMap[text] || text}</Tag>
      }
    },
    {
      title: '配件备注（选填）',
      key: 'remark',
      width: 190,
      render: (_, record) => selectedRowKeys.includes(record.id) ? (
        <Input
          size="small"
          placeholder="如：用于活动端"
          maxLength={200}
          value={remarks[record.id] || ''}
          onChange={e => setRemarks(prev => ({ ...prev, [record.id]: e.target.value }))}
        />
      ) : <Text type="secondary" style={{ fontSize: 12 }}>勾选后填写</Text>
    }
  ]

  const handleConfirm = () => {
    if (selectedRowKeys.length === 0) {
      message.warning('请至少选择一个通用设备')
      return
    }
    // 新格式：携带每个配件的可选备注
    onConfirm(selectedRowKeys.map(id => ({
      genericId: id,
      remark: (remarks[id] || '').trim() || null
    })))
  }

  const rowSelection = {
    selectedRowKeys,
    onChange: setSelectedRowKeys
  }

  return (
    <Modal
      title="从通用设备库选取子设备"
      open={open}
      onCancel={onCancel}
      onOk={handleConfirm}
      okText={`确认选取 (${selectedRowKeys.length})`}
      cancelText="取消"
      width={1100}
      destroyOnHidden
    >
      {/* 搜索栏 */}
      <div style={{ marginBottom: 12, display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <Input.Search
          placeholder="搜索名称/型号"
          value={keyword}
          onChange={e => setKeyword(e.target.value)}
          onSearch={handleSearch}
          style={{ width: 240 }}
          allowClear
          prefix={<SearchOutlined />}
        />
        <Select
          placeholder="类别筛选"
          value={category}
          onChange={v => setCategory(v)}
          style={{ width: 160 }}
          allowClear
          options={categoryOptions}
        />
      </div>

      {/* 智能推荐区域 */}
      {category && (
        <div style={{
          marginBottom: 12, padding: '8px 12px',
          background: '#f6f8fa', borderRadius: 6,
          border: '1px solid #e8e8e8'
        }}>
          <div style={{ fontSize: 12, color: '#666', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 4 }}>
            <ThunderboltOutlined style={{ color: '#faad14' }} />
            <span>「{category}」常用推荐（点击快速选取）</span>
          </div>
          {recommendLoading ? (
            <Spin size="small" />
          ) : recommendations.length > 0 ? (
            <Space wrap size={[4, 4]}>
              {recommendations.map(item => {
                const isSelected = selectedRowKeys.includes(item.id)
                return (
                  <Tag
                    key={item.id}
                    color={isSelected ? 'blue' : 'default'}
                    style={{ cursor: 'pointer', margin: 0 }}
                    onClick={() => handleRecommendClick(item)}
                  >
                    {item.name}
                    <span style={{ color: '#999', marginLeft: 4, fontSize: 11 }}>
                      ({item.referenceCount || 0}次引用)
                    </span>
                  </Tag>
                )
              })}
            </Space>
          ) : (
            <Text type="secondary" style={{ fontSize: 12 }}>该类别暂无推荐数据</Text>
          )}
        </div>
      )}

      {/* 设备列表 */}
      <Table
        rowKey="id"
        rowSelection={rowSelection}
        columns={columns}
        dataSource={dataSource}
        loading={loading}
        scroll={{ y: 400 }}
        pagination={false}
        size="small"
        locale={{ emptyText: '暂无通用设备，请先在通用设备库中添加' }}
      />
    </Modal>
  )
}
