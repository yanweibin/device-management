import React, { useState, useEffect, forwardRef, useImperativeHandle, useRef } from 'react'
import {
  Form, Input, Select, DatePicker, Button, Space, Row, Col,
  Table, Popconfirm, message, Card, TreeSelect, Tooltip, Tag, InputNumber, Upload
} from 'antd'
import { PlusOutlined, DeleteOutlined, EyeOutlined, UploadOutlined } from '@ant-design/icons'
import { emergencyRepairApi } from '../../api/emergencyRepair'
import { equipmentApi } from '../../api/index'
import AcceptanceModal from '../overhaul/AcceptanceModal'
import { useFieldOptions } from '../../contexts/FieldOptionContext'
import { useAuth } from '../../contexts/AuthContext'
import { useNavigate } from 'react-router-dom'
import dayjs from 'dayjs'

const EmergencyRepairForm = forwardRef(function EmergencyRepairForm({ recordId, onSubmit, onCancel }, ref) {
  const navigate = useNavigate()
  const [form] = Form.useForm()
  const [messageApi, contextHolder] = message.useMessage()
  const { getOptions } = useFieldOptions()
  const { hasPermission } = useAuth()
  const canAcceptance = hasPermission('emergency_repair:acceptance')
  const [loading, setLoading] = useState(false)
  const [parts, setParts] = useState([])
  const [subEquipmentRows, setSubEquipmentRows] = useState([])
  const [partSources, setPartSources] = useState([])
  const [watchedEquipmentId, setWatchedEquipmentId] = useState(undefined)
  const [subDeviceSelectKey, setSubDeviceSelectKey] = useState(0)

  const [equipmentTreeData, setEquipmentTreeData] = useState([])
  const equipmentTreeRef = useRef([])
  const equipmentLookupRef = useRef({}) // id -> { name, code, aliases }

  const workshopOptions = getOptions('maintenance.workshop') || []

  // 验收单模态窗口
  const [acceptanceModalOpen, setAcceptanceModalOpen] = useState(false)
  const [acceptanceModalItem, setAcceptanceModalItem] = useState(null)
  const [repairData, setRepairData] = useState(null) // 保存原始记录数据用于验收模态  // 加载设备树（仅一级设备作为下拉选项，但缓存完整树用于子设备选择）
  useEffect(() => {
    equipmentApi.tree().then(res => {
      const fullTree = res.data || []
      equipmentTreeRef.current = fullTree

      // 收集全树节点用于 lookup（仅设备节点，跳过文件夹；文件夹下的设备仍需遍历）
      equipmentLookupRef.current = {}
      const walkAll = (nodes) => {
        for (const n of nodes || []) {
          if (n.nodeType === 'folder') {
            if (n.children?.length) walkAll(n.children)
            continue
          }
          if (n.name && n.id) {
            equipmentLookupRef.current[n.id] = {
              name: n.name,
              code: n.code || '',
              aliases: n.aliases || ''
            }
          }
          if (n.children?.length) walkAll(n.children)
        }
      }
      walkAll(fullTree)

      // 递归收集"一级设备"（parent 为 folder 的 device 节点）
      const collectTopDevices = (nodes, parentType) => {
        const result = []
        for (const n of nodes || []) {
          const nt = n.nodeType
          if (nt === 'device' && parentType === 'folder') {
            result.push({
              value: n.id,
              title: `${n.code || ''} ${n.name}${n.aliases ? ` (${n.aliases})` : ''}`,
              label: `${n.code || ''} ${n.name}${n.aliases ? ` (${n.aliases})` : ''}`,
            })
          }
          if (n.children?.length) {
            result.push(...collectTopDevices(n.children, nt || parentType))
          }
        }
        return result
      }
      const treeData = collectTopDevices(fullTree || [], 'folder')
      setEquipmentTreeData(treeData)
    }).catch(() => {})
  }, [])

  // 加载编辑数据
  useEffect(() => {
    if (recordId) {
      setLoading(true)
      emergencyRepairApi.getRecord(recordId).then(res => {
        const d = res.data
        if (d) {
          form.setFieldsValue({
            equipmentId: d.equipmentId || undefined,
            faultDescription: d.faultDescription,
            faultCause: d.faultCause || undefined,
            repairTime: d.repairStartTime && d.repairEndTime
              ? [dayjs(d.repairStartTime), dayjs(d.repairEndTime)]
              : d.repairStartTime ? [dayjs(d.repairStartTime), null] : undefined,
            handlingResult: d.handlingResult,
            status: d.status || 'completed',
            repairMethod: d.repairMethod || 'self',
            workshop: d.workshop || undefined,
            remark: d.remark || undefined
          })
          setRepairData(d)

          // 恢复子设备行
          const subRows = (d.subEquipmentList || []).map(s => ({
            id: s.equipmentId,
            name: s.equipmentName || equipmentLookupRef.current[s.equipmentId]?.name || '',
            code: s.equipmentNo || equipmentLookupRef.current[s.equipmentId]?.code || ''
          }))
          setSubEquipmentRows(subRows)

          // 恢复配件行
          setParts((d.parts || []).map((p, i) => ({
            ...p,
            key: `existing-${p.id || i}`,
            subEquipmentId: p.subEquipmentId || undefined
          })))
        }
      }).finally(() => setLoading(false))
    }
  }, [recordId])

  // 切换一级设备时清空子设备（新增模式；编辑模式由上方 useEffect 控制）
  useEffect(() => {
    if (!recordId && watchedEquipmentId !== undefined) {
      setSubEquipmentRows([])
      // 清空配件中已选子设备
      setParts(prev => prev.map(p => ({ ...p, subEquipmentId: undefined })))
    }
  }, [watchedEquipmentId, recordId])

  // 子设备变化时，拉取设备信息作为配件来源
  useEffect(() => {
    const ids = subEquipmentRows.map(r => r.id).filter(Boolean)
    if (ids.length === 0) {
      setPartSources([])
      setParts(prev => prev.map(p => ({ ...p, subEquipmentId: undefined, partName: '', partModel: '', partSpec: '' })))
      return
    }
    emergencyRepairApi.getPartSources(ids).then(res => {
      const sources = res.data || []
      setPartSources(sources)
      const validIds = new Set(sources.map(s => s.equipmentId))
      setParts(prev => prev.map(p => {
        if (p.subEquipmentId && !validIds.has(p.subEquipmentId)) {
          return { ...p, subEquipmentId: undefined, partName: '', partModel: '', partSpec: '' }
        }
        return p
      }))
    }).catch(() => setPartSources([]))
  }, [subEquipmentRows])

  useImperativeHandle(ref, () => ({
    submit: () => form.submit()
  }))

  // 从完整树中提取指定节点的子树（用于 TreeSelect）
  const getSubTreeFromRaw = (nodes, rootId) => {
    for (const n of nodes || []) {
      if (n.id === rootId) {
        const toNode = (x) => ({
          value: x.id,
          title: `${x.code || ''} ${x.name}`,
          label: `${x.code || ''} ${x.name}`,
          children: x.children?.length ? x.children.map(toNode) : undefined,
        })
        return (n.children || []).map(toNode)
      }
      if (n.children?.length) {
        const found = getSubTreeFromRaw(n.children, rootId)
        if (found) return found
      }
    }
    return undefined
  }

  // 添加子设备行
  const addSubEquipmentRow = (deviceId, deviceName, deviceCode) => {
    if (subEquipmentRows.some(r => r.id === deviceId)) return
    setSubEquipmentRows(prev => [...prev, { id: deviceId, name: deviceName, code: deviceCode || '' }])
    setSubDeviceSelectKey(k => k + 1)
  }

  const removeSubEquipmentRow = (idx) => {
    const removed = subEquipmentRows[idx]
    setSubEquipmentRows(prev => prev.filter((_, i) => i !== idx))
    // 同步清理配件中引用该子设备的来源
    if (removed) {
      setParts(prev => prev.map(p => p.subEquipmentId === removed.id ? { ...p, subEquipmentId: undefined } : p))
    }
  }

  // 添加配件行
  const addPart = () => {
    setParts(prev => [...prev, {
      key: `new-${Date.now()}`,
      partSourceType: 'custom',
      partName: '',
      partModel: '',
      partSpec: '',
      quantity: 1,
      unit: '个',
      subEquipmentId: undefined,
      oldPartCondition: '',
      remark: ''
    }])
  }

  // 删除配件行
  const removePart = (key) => {
    setParts(prev => prev.filter(p => p.key !== key))
  }

  // 更新配件字段
  const updatePart = (key, field, value) => {
    setParts(prev => prev.map(p => p.key === key ? { ...p, [field]: value } : p))
  }

  // 提交
  const handleFinish = async () => {
    try {
      const values = await form.validateFields()

      const payload = {
        equipmentId: values.equipmentId || null,
        faultDescription: values.faultDescription,
        faultCause: values.faultCause || null,
        repairStartTime: values.repairTime?.[0] ? values.repairTime[0].format('YYYY-MM-DDTHH:mm:ss') : null,
        repairEndTime: values.repairTime?.[1] ? values.repairTime[1].format('YYYY-MM-DDTHH:mm:ss') : null,
        handlingResult: values.handlingResult,
        status: values.status || 'completed',
        repairMethod: values.repairMethod || 'self',
        workshop: values.workshop || null,
        remark: values.remark || null,
        subEquipmentIds: subEquipmentRows.map(r => r.id),
        parts: parts.filter(p => p.partName).map(p => ({
          partSourceType: p.partSourceType || 'custom',
          partName: p.partName,
          partModel: p.partModel || null,
          partSpec: p.partSpec || null,
          quantity: p.quantity || 1,
          unit: p.unit || '个',
          subEquipmentId: p.subEquipmentId || null,
          oldPartCondition: p.oldPartCondition || null,
          remark: p.remark || null
        }))
      }
      onSubmit(payload)
    } catch (e) {
      if (e?.errorFields) return // 校验错误
      messageApi.error(e?.message || '提交失败')
    }
  }

  const partColumns = [
    {
      title: '来源方式',
      dataIndex: 'partSourceType',
      width: 80,
      render: (_, record) => (
        <Select
          size="small"
          value={record.partSourceType || 'custom'}
          style={{ width: '100%' }}
          options={[
            { label: '自定义', value: 'custom' }
          ]}
        />
      )
    },
    {
      title: '配件名称',
      dataIndex: 'partName',
      width: 120,
      render: (_, record) => (
        <Input
          size="small"
          placeholder="必填"
          value={record.partName}
          onChange={(e) => updatePart(record.key, 'partName', e.target.value)}
        />
      )
    },
    {
      title: '型号',
      dataIndex: 'partModel',
      width: 110,
      render: (_, record) => (
        <Input
          size="small"
          placeholder="选填"
          value={record.partModel}
          onChange={(e) => updatePart(record.key, 'partModel', e.target.value)}
        />
      )
    },
    {
      title: '规格',
      dataIndex: 'partSpec',
      width: 110,
      render: (_, record) => (
        <Input
          size="small"
          placeholder="选填"
          value={record.partSpec}
          onChange={(e) => updatePart(record.key, 'partSpec', e.target.value)}
        />
      )
    },
    {
      title: '数量',
      dataIndex: 'quantity',
      width: 60,
      render: (_, record) => (
        <InputNumber
          size="small"
          min={1}
          max={9999}
          value={record.quantity}
          onChange={(v) => updatePart(record.key, 'quantity', v || 1)}
          style={{ width: '100%' }}
        />
      )
    },
    {
      title: '单位',
      dataIndex: 'unit',
      width: 55,
      render: (_, record) => (
        <Select
          size="small"
          value={record.unit || '个'}
          onChange={(v) => updatePart(record.key, 'unit', v)}
          style={{ width: '100%' }}
          options={[
            { label: '个', value: '个' },
            { label: '套', value: '套' },
            { label: '台', value: '台' },
            { label: '米', value: '米' },
            { label: '根', value: '根' },
            { label: 'kg', value: 'kg' }
          ]}
        />
      )
    },
    {
      title: '',
      width: 40,
      render: (_, record) => (
        <Popconfirm title="确定删除该配件？" onConfirm={() => removePart(record.key)}>
          <Button type="link" size="small" danger icon={<DeleteOutlined />} />
        </Popconfirm>
      )
    }
  ]

  // 当前一级设备的子树
  const currentSubTree = watchedEquipmentId
    ? getSubTreeFromRaw(equipmentTreeRef.current, watchedEquipmentId)
    : undefined

  // 已添加子设备去重
  const addedSubIds = new Set(subEquipmentRows.map(r => r.id))
  const markDisabled = (nodes) => nodes.map(n => ({
    ...n,
    disabled: addedSubIds.has(n.value),
    children: n.children ? markDisabled(n.children) : undefined,
  }))
  const filteredSubTree = currentSubTree && currentSubTree.length > 0
    ? markDisabled(currentSubTree)
    : []

  return (
    <>
    <Form
      form={form}
      layout="vertical"
      onFinish={handleFinish}
      initialValues={{ status: 'completed' }}
    >
      <EquipmentIdWatcher form={form} onChange={setWatchedEquipmentId} />
      <div className="emergency-section-title">基本信息</div>

      <Row gutter={16}>
        <Col span={24}>
          <Form.Item
            name="equipmentId"
            label="关联设备（设备清单）"
            rules={[{ required: true, message: '请选择关联设备' }]}
          >
            <TreeSelect
              placeholder="请选择一级设备（支持按名称/别名/编号搜索）"
              treeData={equipmentTreeData}
              allowClear
              showSearch
              treeNodeFilterProp="title"
              filterTreeNode={(input, node) =>
                (node?.title || '').toLowerCase().includes(input.toLowerCase())
              }
              styles={{ popup: { root: { maxHeight: 400, overflow: 'auto' } } }}
            />
          </Form.Item>
        </Col>
      </Row>

      {/* 子设备区域 */}
      {watchedEquipmentId && (filteredSubTree.length > 0 || subEquipmentRows.length > 0) && (
        <>
          <div className="emergency-section-title">
            子设备清单
            <span className="section-title-extra">
              <Tooltip title="选择一级设备后，可添加其下级设备作为本次抢修涉及的子设备">
                <Tag size="small" style={{ marginLeft: 8 }}>可选</Tag>
              </Tooltip>
            </span>
          </div>

          {subEquipmentRows.length > 0 && (
            <div style={{ marginBottom: 12 }}>
              {subEquipmentRows.map((row, idx) => {
                const parentTitle = equipmentLookupRef.current[watchedEquipmentId]?.name || ''
                return (
                  <Card key={row.id} size="small" style={{ marginBottom: 8, background: '#fafafa' }}>
                    <Row align="middle">
                      <Col flex="auto">
                        <span style={{ fontSize: 13 }}>
                          <Tag color="blue">{parentTitle}</Tag>
                          <span style={{ margin: '0 4px', color: '#999' }}>→</span>
                          <strong>{row.code} {row.name}</strong>
                        </span>
                      </Col>
                      <Col flex="none">
                        <Space size={0}>
                          <Tooltip title="查看设备详情">
                            <Button type="text" size="small" icon={<EyeOutlined />}
                              onClick={() => navigate(`/equipment/${row.id}`)} />
                          </Tooltip>
                          <Button type="text" danger size="small" icon={<DeleteOutlined />}
                            onClick={() => removeSubEquipmentRow(idx)} />
                        </Space>
                      </Col>
                    </Row>
                  </Card>
                )
              })}
            </div>
          )}

          {filteredSubTree.length > 0 && (
            <div style={{ marginBottom: 16, display: 'flex', gap: 8 }}>
              <TreeSelect
                key={subDeviceSelectKey}
                placeholder="+ 添加子设备（仅限当前设备子树）"
                treeData={filteredSubTree}
                showSearch
                treeNodeFilterProp="title"
                filterTreeNode={(input, node) =>
                  (node?.title || '').toLowerCase().includes(input.toLowerCase())
                }
                value={undefined}
                onChange={(value, label) => {
                  if (value) {
                    const labelText = Array.isArray(label) ? label[label.length - 1] : label || ''
                    const codeMatch = labelText.match(/^(\S+)\s/)
                    addSubEquipmentRow(value, labelText.replace(/^\S+\s/, ''), codeMatch ? codeMatch[1] : '')
                  }
                }}
                style={{ flex: 1, minWidth: 200 }}
                styles={{ popup: { root: { maxHeight: 400, overflow: 'auto' } } }}
                allowClear={false}
              />
              <span style={{ fontSize: 12, color: '#999', lineHeight: '32px', whiteSpace: 'nowrap' }}>
                从设备树中选择子设备
              </span>
            </div>
          )}
        </>
      )}

      <Form.Item
        name="faultDescription"
        label="故障描述"
        rules={[{ required: true, message: '请输入故障描述' }]}
      >
        <Input.TextArea rows={3} placeholder="描述故障现象，如：1#压缩机运行中异响停机，经检查发现轴承损坏" />
      </Form.Item>

      <Form.Item name="faultCause" label="故障原因分析">
        <Input.TextArea rows={2} placeholder="初步判断的故障原因（选填）" />
      </Form.Item>

      <Form.Item
        name="handlingResult"
        label="处理结果"
        rules={[{ required: true, message: '请输入处理结果' }]}
      >
        <Input.TextArea rows={2} placeholder="描述处理措施及恢复情况" />
      </Form.Item>

      <Row gutter={16}>
        <Col span={12}>
          <Form.Item
            name="repairTime"
            label="抢修时间"
            rules={[{ required: true, message: '请选择抢修时间' }]}
          >
            <DatePicker.RangePicker
              showTime={{ format: 'HH:mm' }}
              format="YYYY-MM-DD HH:mm"
              style={{ width: '100%' }}
              placeholder={['开始时间', '结束时间']}
            />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item name="workshop" label="所属车间">
            <Select allowClear placeholder="选择车间" options={workshopOptions} showSearch filterOption={(input, option) =>
              (option?.label ?? '').toLowerCase().includes(input.toLowerCase())
            } />
          </Form.Item>
        </Col>
      </Row>

      <Form.Item name="status" label="状态">
        <Select
          style={{ width: '100%' }}
          options={[
            { label: '待处理', value: 'pending' },
            { label: '处理中', value: 'in_progress' },
            { label: '已完成', value: 'completed' }
          ]}
        />
      </Form.Item>

      <Row gutter={16}>
        <Col span={12}>
          <Form.Item name="repairMethod" label="检修方式" initialValue="self">
            <Select
              style={{ width: '100%' }}
              options={[
                { label: '自行检修', value: 'self' },
                { label: '外协检修', value: 'outside' }
              ]}
            />
          </Form.Item>
        </Col>
      </Row>

      <Form.Item noStyle shouldUpdate={(prev, cur) => prev.repairMethod !== cur.repairMethod}>
        {({ getFieldValue }) => {
          const method = getFieldValue('repairMethod')
          if (method !== 'outside') return null
          return (
            <>
              {recordId && canAcceptance && (
                <div style={{ marginBottom: 16 }}>
                  <Button
                    type="primary"
                    ghost
                    icon={<UploadOutlined />}
                    onClick={() => {
                      setAcceptanceModalItem({
                        id: recordId,
                        acceptance: repairData?.acceptance || null,
                        planStartDate: repairData?.repairStartTime || null,
                        planEndDate: repairData?.repairEndTime || null,
                      })
                      setAcceptanceModalOpen(true)
                    }}
                  >
                    验收单
                  </Button>
                </div>
              )}
            </>
          )
        }}
      </Form.Item>

      <Form.Item name="remark" label="备注">
        <Input.TextArea rows={2} placeholder="其他备注信息（选填）" />
      </Form.Item>

      <div className="emergency-section-title">
        更换配件明细
        <span className="section-title-extra">
          <Button
            type="link"
            size="small"
            icon={<PlusOutlined />}
            onClick={addPart}
          >
            添加配件
          </Button>
        </span>
      </div>

      <Table
        rowKey="key"
        columns={partColumns}
        dataSource={parts}
        pagination={false}
        size="small"
        className="emergency-repair-parts-table"
        locale={{ emptyText: '暂未添加配件，点击上方"添加配件"按钮录入' }}
        style={{ marginBottom: 8 }}
        expandable={{
          expandedRowRender: (record) => (
            <div style={{ display: 'flex', gap: 12, padding: '4px 0' }}>
              <div style={{ flex: 1 }}>
                <span style={{ fontSize: 12, color: '#999', marginRight: 6 }}>旧件状态</span>
                <Input
                  size="small"
                  placeholder="选填"
                  value={record.oldPartCondition}
                  onChange={(e) => updatePart(record.key, 'oldPartCondition', e.target.value)}
                  style={{ width: 'calc(100% - 68px)' }}
                />
              </div>
              <div style={{ flex: 1 }}>
                <span style={{ fontSize: 12, color: '#999', marginRight: 6 }}>备注</span>
                <Input
                  size="small"
                  placeholder="选填"
                  value={record.remark}
                  onChange={(e) => updatePart(record.key, 'remark', e.target.value)}
                  style={{ width: 'calc(100% - 36px)' }}
                />
              </div>
            </div>
          ),
          rowExpandable: () => true,
          expandIcon: ({ expanded, onExpand, record }) => (
            <span
              onClick={e => onExpand(record, e)}
              style={{ color: '#1890ff', cursor: 'pointer', fontSize: 12, userSelect: 'none' }}
            >
              {expanded ? '收起' : '更多'}
            </span>
          )
        }}
      />
      {contextHolder}
    </Form>
      <AcceptanceModal
        open={acceptanceModalOpen}
        onClose={() => {
          setAcceptanceModalOpen(false)
          // 刷新验收数据以便下次打开时显示最新
          if (recordId) {
            emergencyRepairApi.getAcceptance(recordId).then(res => {
              setRepairData(prev => prev ? { ...prev, acceptance: JSON.stringify(res.data || {}) } : prev)
            }).catch(() => {})
          }
        }}
        item={acceptanceModalItem}
        onSave={(itemId, acceptanceJson) => {
          emergencyRepairApi.saveAcceptance(itemId, { ...JSON.parse(acceptanceJson) }).then(() => {
            messageApi.success('验收单已保存')
          }).catch(() => messageApi.error('保存失败'))
        }}
      />
    </>
  )
})

// 监听 Form 内 equipmentId 变化，需在 Form 内部渲染以消除 useForm 未连接警告
function EquipmentIdWatcher({ form, onChange }) {
  const equipmentId = Form.useWatch('equipmentId', form)
  useEffect(() => {
    onChange(equipmentId)
  }, [equipmentId, onChange])
  return null
}

export default EmergencyRepairForm
