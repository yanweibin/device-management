import React, { useState, useEffect } from 'react'
import { Space, Button, Row, Col, Form, Input, InputNumber, Select, AutoComplete, Switch, App, Tooltip, Dropdown, Modal, Table } from 'antd'
import { MinusCircleOutlined, PlusOutlined, CaretRightOutlined, CaretDownOutlined } from '@ant-design/icons'
import { equipmentApi, fieldOptionApi, paramTemplateApi, deviceCategoryApi } from '../../api'
import { useFieldOptions } from '../../contexts/FieldOptionContext'

/**
 * 增量合并参数：保留已有参数数据，仅补充缺失的字段
 * - 新增参数：paramKey 不存在于已有参数 → 直接添加，paramValue 使用 designValue
 * - 已有参数的 paramValue：保持原值不覆盖（即使是空值也不覆盖）
 * - 已有参数的元数据：从新参数补充缺失的字段，但不覆盖已有值
 *
 * @param {Array} existingParams - 已有参数列表
 * @param {Array} newParams - 待合并的新参数列表
 * @returns {{ merged: Array, addedCount: number, supplementedCount: number, skippedCount: number }}
 */
function mergeParams(existingParams, newParams) {
  const metadataKeys = [
    'unit', 'paramGroup', 'paramType', 'upperLimit', 'lowerLimit',
    'isCritical', 'designValue', 'enumFieldCode', 'templateId', 'sortOrder'
  ]
  const isMissing = (val) => val == null || val === ''

  let addedCount = 0
  let supplementedCount = 0
  let skippedCount = 0

  const result = existingParams.map(p => ({ ...p }))

  for (const newParam of newParams) {
    const existingIdx = result.findIndex(p => p.paramKey === newParam.paramKey)
    if (existingIdx === -1) {
      // 新增参数：直接添加
      result.push(newParam)
      addedCount++
    } else {
      // 已有参数：补充缺失的元数据，但不覆盖 paramValue
      let supplemented = false
      for (const key of metadataKeys) {
        if (!isMissing(newParam[key]) && isMissing(result[existingIdx][key])) {
          result[existingIdx][key] = newParam[key]
          supplemented = true
        }
      }
      if (supplemented) {
        supplementedCount++
      } else {
        skippedCount++
      }
    }
  }

  return { merged: result, addedCount, supplementedCount, skippedCount }
}

/**
 * 技术参数管理组件
 * 支持从模板加载参数、继承父设备参数、自定义参数增删
 *
 * @param {object} form - Ant Design Form 实例
 * @param {object} record - 当前编辑记录
 * @param {number|string} parentId - 父设备ID
 * @param {Array} categoryOptions - 类别选项
 * @param {string} ownerType - 所属类型: 'equipment' | 'generic_equipment'，默认 'equipment'
 */
export default function ParamSection({ form, record, parentId, categoryOptions, ownerType = 'equipment' }) {
  const { message } = App.useApp()
  const { getOptions } = useFieldOptions()
  const [paramGroupOptions, setParamGroupOptions] = useState([])
  const [paramTypeOptions, setParamTypeOptions] = useState([])
  const [loading, setLoading] = useState(false)
  // 缓存枚举型字段的选项：{ [enumFieldCode]: [{value, label}] }
  const [enumOptionsMap, setEnumOptionsMap] = useState({})
  // 底部自定义参数输入的分组名
  const [customGroup, setCustomGroup] = useState(undefined)
  // 折叠状态：已折叠的分组名称集合
  const [collapsedGroups, setCollapsedGroups] = useState(new Set())
  const [standardTypeOptions, setStandardTypeOptions] = useState([])
  const [selectedStandardType, setSelectedStandardType] = useState(undefined)
  const [sameTypeDevices, setSameTypeDevices] = useState([])
  const [copySourceId, setCopySourceId] = useState(undefined)

  // 监听设备类别变化，更新可选标准类型
  const watchedCategory = Form.useWatch('category', form)
  useEffect(() => {
    setParamGroupOptions(getOptions('equipment.param_group'))
    setParamTypeOptions(getOptions('equipment.param_type'))
  }, [getOptions])

  // 设备类别变化时加载同类别设备列表（用于复制参数）
  useEffect(() => {
    if (!watchedCategory) { setSameTypeDevices([]); setCopySourceId(undefined); return }
    equipmentApi.page({ categoryFilter: watchedCategory, pageSize: 200, includeAllLevels: true }).then(res => {
      setSameTypeDevices((res.data?.records || res.data || []).filter(d => !record || d.id !== record.id))
    }).catch(() => {})
  }, [watchedCategory, record])

  // 设备类别变化时从标准类型树加载子节点
  useEffect(() => {
    if (!watchedCategory) {
      setStandardTypeOptions([])
      setSelectedStandardType(undefined)
      return
    }
    deviceCategoryApi.getTree().then(res => {
      const tree = res.data || []
      // 递归查找选中类别的子节点
      const findChildren = (nodes, searchName) => {
        for (const n of nodes) {
          if (n.name === searchName || n.code === searchName) {
            return (n.children || []).map(c => ({ value: c.code || c.name, label: c.name }))
          }
          const found = findChildren(n.children || [], searchName)
          if (found) return found
        }
        return null
      }
      const children = findChildren(tree, watchedCategory)
      if (children && children.length > 0) {
        setStandardTypeOptions(children)
        setSelectedStandardType(children.length === 1 ? children[0].value : undefined)
      } else {
        // 无子节点 → 显示全部有模板的标准类型
        paramTemplateApi.getCategories().then(res2 => {
          const all = (res2.data || []).filter(c => c && c.trim())
          const cats = all.map(c => ({ value: c, label: c }))
          setStandardTypeOptions(cats)
          setSelectedStandardType(cats.length === 1 ? cats[0].value : undefined)
        }).catch(() => {})
      }
    }).catch(() => {})
  }, [watchedCategory])

  // 加载枚举型字段的选项（动态字段码，保留直接 API 调用）
  const loadEnumOptions = async (fieldCode) => {
    if (!fieldCode || enumOptionsMap[fieldCode]) return enumOptionsMap[fieldCode]
    try {
      const res = await fieldOptionApi.getOptionsByField(fieldCode)
      const opts = (res.data || []).map(o => ({ value: o.value, label: o.label }))
      setEnumOptionsMap(prev => ({ ...prev, [fieldCode]: opts }))
      return opts
    } catch {
      return []
    }
  }

  const copyFromDevice = async () => {
    if (!copySourceId) { message.warning('请先选择要复制的设备'); return }
    setLoading(true)
    try {
      const res = await equipmentApi.detail(copySourceId)
      const sourceParams = res.data?.params || []
      if (sourceParams.length === 0) { message.info('源设备无技术参数'); return }
      const existingParams = form.getFieldValue('params') || []
      const existingMap = new Map(existingParams.map(p => [p.paramKey, p]))
      let addedCount = 0, filledCount = 0

      const merged = [...existingParams]
      for (const src of sourceParams) {
        const exist = existingMap.get(src.paramKey)
        if (!exist) {
          // 新参数：完整添加
          merged.push({
            paramKey: src.paramKey,
            paramValue: src.paramValue ?? '',
            paramGroup: src.paramGroup,
            paramType: src.paramType,
            unit: src.unit,
            isCritical: src.isCritical,
            designValue: src.designValue,
            upperLimit: src.upperLimit,
            lowerLimit: src.lowerLimit,
            templateId: src.templateId,
            sortOrder: src.sortOrder,
            enumFieldCode: src.enumFieldCode,
          })
          addedCount++
        } else if (!exist.paramValue || exist.paramValue === '') {
          // 已有参数但值为空：填充值
          exist.paramValue = src.paramValue ?? ''
          filledCount++
        }
      }
      form.setFieldsValue({ params: merged })
      for (const code of [...new Set(sourceParams.filter(p => p.paramType === 'enum' && p.enumFieldCode).map(p => p.enumFieldCode))]) {
        await loadEnumOptions(code)
      }
      const parts = []
      if (addedCount > 0) parts.push(`新增 ${addedCount} 个参数`)
      if (filledCount > 0) parts.push(`填充 ${filledCount} 个空值`)
      message.success(`已从「${res.data?.name || res.data?.code}」${parts.join('，')}`)
    } catch {
      message.error('复制失败')
    } finally { setLoading(false) }
  }

  const loadFromTemplate = async () => {
    const category = form.getFieldValue('category')
    if (!category) { message.warning('请先选择设备类别'); return }
    const standardCode = selectedStandardType
    if (!standardCode) { message.warning('请先选择标准类型'); return }
    setLoading(true)
    try {
      const res = await paramTemplateApi.getByCategory(standardCode)
      const templates = res.data || []
      if (templates.length === 0) {
        message.info('未找到该设备类别的参数模板，请先前往「系统管理 > 参数模板管理」添加')
        return
      }
      const existingParams = form.getFieldValue('params') || []
      const templateParams = templates.map(t => ({
        paramKey: t.paramKey,
        paramValue: t.paramType === 'boolean' ? false : (t.designValue || ''),
        paramGroup: t.paramGroup,
        paramType: t.paramType,
        unit: t.unit,
        isCritical: t.isCritical,
        designValue: t.designValue,
        upperLimit: t.upperLimit,
        lowerLimit: t.lowerLimit,
        templateId: t.id,
        sortOrder: t.sortOrder,
        enumFieldCode: t.enumFieldCode
      }))
      const { merged, addedCount, supplementedCount, skippedCount } = mergeParams(existingParams, templateParams)
      form.setFieldsValue({ params: merged })
      // 预加载所有枚举型字段的选项
      const enumCodes = templates.filter(t => t.paramType === 'enum' && t.enumFieldCode).map(t => t.enumFieldCode)
      for (const code of [...new Set(enumCodes)]) {
        await loadEnumOptions(code)
      }
      // 构建合并结果提示
      const parts = []
      if (addedCount > 0) parts.push(`新增 ${addedCount} 个参数`)
      if (supplementedCount > 0) parts.push(`补充 ${supplementedCount} 个参数的元数据`)
      if (skippedCount > 0) parts.push(`跳过 ${skippedCount} 个完整参数`)
      if (parts.length === 0) {
        message.info('参数模板中所有参数已存在且完整，无需变更')
      } else {
        message.success(parts.join('，'))
      }
    } catch (err) {
      if (err?.response?.status === 404) {
        message.info('未找到该设备类别的参数模板，请先前往「系统管理 > 参数模板管理」添加')
      } else {
        message.error('加载参数模板失败：' + (err?.response?.data?.message || err?.message || '未知错误'))
      }
    }
    finally { setLoading(false) }
  }

  const inheritFromParent = async () => {
    if (!parentId) { message.warning('当前无父设备'); return }
    setLoading(true)
    try {
      const res = await equipmentApi.detail(parentId)
      const parent = res.data
      const parentParams = (parent.params || []).map(p => ({
        ...p,
        id: undefined,
        equipmentId: undefined,
        paramValue: p.paramValue ?? (p.paramType === 'boolean' ? false : '')
      }))
      const existingParams = form.getFieldValue('params') || []
      const { merged, addedCount, supplementedCount, skippedCount } = mergeParams(existingParams, parentParams)
      form.setFieldsValue({ params: merged })
      // 预加载枚举选项
      const enumCodes = parentParams.filter(p => p.paramType === 'enum' && p.enumFieldCode).map(p => p.enumFieldCode)
      for (const code of [...new Set(enumCodes)]) {
        await loadEnumOptions(code)
      }
      const parts = []
      if (addedCount > 0) parts.push(`新增 ${addedCount} 个参数`)
      if (supplementedCount > 0) parts.push(`补充 ${supplementedCount} 个参数的元数据`)
      if (skippedCount > 0) parts.push(`跳过 ${skippedCount} 个完整参数`)
      if (parts.length === 0) {
        message.info('父设备参数已全部存在且完整，无需变更')
      } else {
        message.success(parts.join('，'))
      }
    } catch { message.error('加载父设备参数失败') }
    finally { setLoading(false) }
  }

  const clearParams = () => {
    form.setFieldsValue({ params: [] })
  }

  const toggleGroup = (group) => {
    setCollapsedGroups(prev => {
      const next = new Set(prev)
      if (next.has(group)) {
        next.delete(group)
      } else {
        next.add(group)
      }
      return next
    })
  }

  const params = Form.useWatch('params', form) || []
  const grouped = params.reduce((acc, p, idx) => {
    const g = p.paramGroup || ''
    if (!acc[g]) acc[g] = []
    acc[g].push({ ...p, _index: idx })
    return acc
  }, {})

  // 根据参数类型渲染值输入控件
  const renderValueInput = (item, rest, name) => {
    const type = item.paramType
    const commonStyle = { width: '100%' }

    if (type === 'boolean') {
      return (
        <Form.Item {...rest} name={[name, 'paramValue']} noStyle valuePropName="checked">
          <Switch size="small" checkedChildren="是" unCheckedChildren="否" />
        </Form.Item>
      )
    }

    if (type === 'number') {
      const min = item.lowerLimit != null ? Number(item.lowerLimit) : undefined
      const max = item.upperLimit != null ? Number(item.upperLimit) : undefined
      return (
        <Form.Item {...rest} name={[name, 'paramValue']} noStyle>
          <InputNumber size="small" placeholder="数值" style={commonStyle} min={min} max={max} />
        </Form.Item>
      )
    }

    if (type === 'enum') {
      const opts = item.enumFieldCode ? (enumOptionsMap[item.enumFieldCode] || []) : []
      return (
        <Form.Item {...rest} name={[name, 'paramValue']} noStyle>
          <Select
            size="small" placeholder={item.enumFieldCode ? '请选择' : '未配置枚举来源'}
            options={opts} style={commonStyle} allowClear
            onFocus={() => item.enumFieldCode && loadEnumOptions(item.enumFieldCode)}
            disabled={!item.enumFieldCode}
          />
        </Form.Item>
      )
    }

    // table / 表格型：弹窗编辑
    if (type === 'table') {
      const cols = parseTableColumns(item.designValue)
      return <TableValueCell {...{ name, item, cols, rest }} />
    }

    // longtext / 长文本
    if (type === 'longtext') {
      return (
        <Form.Item {...rest} name={[name, 'paramValue']} noStyle>
          <Input.TextArea rows={2} placeholder="参数值" size="small" style={commonStyle} />
        </Form.Item>
      )
    }

    // text / 默认
    return (
      <Form.Item {...rest} name={[name, 'paramValue']} noStyle>
        <Input placeholder="参数值" size="small" />
      </Form.Item>
    )
  }

  return (
    <div>
      <Space style={{ marginBottom: 12 }} wrap>
        <span style={{ fontSize: 13, color: '#666' }}>标准类型：</span>
        <Select
          size="small"
          style={{ width: 200 }}
          placeholder="选择标准类型"
          value={selectedStandardType}
          onChange={setSelectedStandardType}
          options={standardTypeOptions}
          allowClear
          notFoundContent="未找到标准类型"
        />
        <Button size="small" type="primary" loading={loading} onClick={loadFromTemplate}>从模板加载参数</Button>
        {parentId && <Button size="small" onClick={inheritFromParent}>继承父设备参数</Button>}
        {sameTypeDevices.length > 0 && (
          <>
            <Select size="small" style={{ width: 220 }} placeholder="选择同类别设备复制"
              value={copySourceId} onChange={setCopySourceId} allowClear showSearch
              filterOption={(input, option) => option.label.toLowerCase().includes(input.toLowerCase())}
              options={sameTypeDevices.map(d => ({ value: d.id, label: `${d.code} ${d.name || ''}` }))} />
            <Button size="small" onClick={copyFromDevice} disabled={!copySourceId}>复制参数</Button>
          </>
        )}
        <Button size="small" danger onClick={clearParams}>清空参数</Button>
      </Space>
      <Form.List name="params">
        {(fields, { add, remove }) => (
          <>
            {Object.entries(grouped).map(([group, items]) => {
              const isCollapsed = collapsedGroups.has(group)
              const displayGroup = group || '未分组'
              return (
                <div key={group} style={{ marginBottom: 12, padding: '8px 12px', background: '#fafafa', borderRadius: 6, border: '1px solid #e8e8e8' }}>
                  <div
                    style={{ fontSize: 13, fontWeight: 500, color: '#1677ff', marginBottom: isCollapsed ? 0 : 8, cursor: 'pointer', display: 'flex', alignItems: 'center', userSelect: 'none' }}
                    onClick={() => toggleGroup(group)}
                  >
                    <span style={{ color: '#1890ff', fontSize: 11, marginRight: 6, transition: 'transform 0.2s' }}>
                      {isCollapsed ? <CaretRightOutlined /> : <CaretDownOutlined />}
                    </span>
                    {displayGroup}
                    <span style={{ color: '#999', fontSize: 12, marginLeft: 8, fontWeight: 400 }}>
                      ({items.length})
                    </span>
                    {!isCollapsed && (
                      <Tooltip title={`向「${displayGroup}」添加参数`}>
                        <Button
                          type="text" size="small"
                          icon={<PlusOutlined style={{ fontSize: 12 }} />}
                          onClick={(e) => {
                            e.stopPropagation()
                            add({ paramGroup: group, paramType: 'text' })
                          }}
                          style={{ marginLeft: 'auto', color: '#1677ff' }}
                        />
                      </Tooltip>
                    )}
                  </div>
                  {!isCollapsed && items.map(item => {
                    const field = fields.find(f => f.name === item._index)
                    if (!field) return null
                    const { key, name, ...rest } = field
                    return (
                      <Row key={key} gutter={8} align="middle" style={{ marginBottom: 6 }}>
                        <Col span={5}>
                          <Form.Item {...rest} name={[name, 'paramKey']} noStyle>
                            <Input placeholder="参数名称" disabled={!!item.templateId} size="small" />
                          </Form.Item>
                        </Col>
                        <Col span={5}>
                          {renderValueInput(item, rest, name)}
                        </Col>
                        <Col span={2}>
                          <Form.Item {...rest} name={[name, 'unit']} noStyle>
                            <Input placeholder="单位" size="small" />
                          </Form.Item>
                        </Col>
                        <Col span={3}>
                          <Form.Item {...rest} name={[name, 'paramType']} noStyle>
                            <Select placeholder="类型" options={paramTypeOptions} size="small" />
                          </Form.Item>
                        </Col>
                        <Col span={3}>
                          <Form.Item {...rest} name={[name, 'paramGroup']} noStyle>
                            <AutoComplete placeholder="输入或选择分组" options={paramGroupOptions} size="small" style={{ width: '100%' }} />
                          </Form.Item>
                        </Col>
                        <Col span={2}>
                          <Form.Item {...rest} name={[name, 'isCritical']} noStyle valuePropName="checked">
                            <Switch size="small" checkedChildren="关键" unCheckedChildren="-" />
                          </Form.Item>
                        </Col>
                        <Col span={2}>
                          <Form.Item {...rest} name={[name, 'designValue']} noStyle>
                            <Input placeholder="设计值" size="small" />
                          </Form.Item>
                        </Col>
                        <Col span={1}>
                          <MinusCircleOutlined style={{ color: '#ff4d4f', cursor: 'pointer', fontSize: 14 }}
                            onClick={() => remove(name)} />
                        </Col>
                      </Row>
                    )
                  })}
                </div>
              )
            })}
            <div style={{ display: 'flex', gap: 8, marginTop: 4, alignItems: 'center' }}>
              <AutoComplete
                placeholder="输入或选择分组名称"
                options={paramGroupOptions}
                size="middle"
                style={{ flex: 1 }}
                value={customGroup}
                onChange={setCustomGroup}
                allowClear
              />
              <Dropdown
                menu={{
                  items: paramTypeOptions.map(opt => ({
                    key: opt.value,
                    label: opt.label,
                    onClick: () => add({ paramGroup: customGroup || '', paramType: opt.value })
                  }))
                }}
                trigger={['click']}
              >
                <Button type="dashed" icon={<PlusOutlined />}>
                  添加自定义参数
                </Button>
              </Dropdown>
            </div>
          </>
        )}
      </Form.List>
    </div>
  )
}

// 解析表格列定义
function parseTableColumns(designValue) {
  if (!designValue) return []
  try { return JSON.parse(designValue).columns || [] } catch { return [] }
}

// 表格型参数值单元格
function TableValueCell({ name, item, cols, rest }) {
  const form = Form.useFormInstance()
  const [visible, setVisible] = useState(false)
  const value = Form.useWatch(['params', name, 'paramValue'], form)

  let rows = []
  try { rows = value ? JSON.parse(value) : [] } catch { rows = [] }
  if (!Array.isArray(rows)) rows = []

  const rowCount = rows.length

  const openEditor = () => setVisible(true)

  const saveRows = (newRows) => {
    form.setFieldValue(['params', name, 'paramValue'], JSON.stringify(newRows.filter(r => Object.values(r).some(v => v))))
    setVisible(false)
  }

  return (
    <>
      <Form.Item {...rest} name={[name, 'paramValue']} noStyle>
        <Input
          size="small"
          readOnly
          placeholder={rowCount ? `${rowCount} 行` : '点击编辑表格'}
          style={{ cursor: 'pointer', background: '#fafafa' }}
          onClick={openEditor}
        />
      </Form.Item>
      <Modal
        title={`编辑 - ${item.paramKey}`}
        open={visible}
        width={700}
        onCancel={() => setVisible(false)}
        footer={null}
        destroyOnClose
      >
        <TableEditor columns={cols} data={rows} onSave={saveRows} onCancel={() => setVisible(false)} />
      </Modal>
    </>
  )
}

// 表格编辑器
function TableEditor({ columns, data, onSave, onCancel }) {
  const [rows, setRows] = useState(() => {
    const d = data.length > 0 ? data : [{}]
    return d.map(r => {
      const obj = {}
      columns.forEach(c => { obj[c] = r[c] || '' })
      return obj
    })
  })

  const addRow = () => setRows([...rows, Object.fromEntries(columns.map(c => [c, '']))])

  const removeRow = (i) => setRows(rows.filter((_, idx) => idx !== i))

  const updateCell = (i, col, val) => {
    const next = [...rows]
    next[i] = { ...next[i], [col]: val }
    setRows(next)
  }

  const tableCols = columns.map(c => ({
    title: c, dataIndex: c, key: c,
    render: (v, _, i) => <Input value={v || ''} onChange={e => updateCell(i, c, e.target.value)} size="small" />
  }))

  return (
    <div>
      <Table rowKey={(_, i) => i} columns={tableCols} dataSource={rows} pagination={false} size="small"
        footer={() => <Button type="dashed" size="small" icon={<PlusOutlined />} onClick={addRow}>添加行</Button>}
      />
      <div style={{ marginTop: 12, textAlign: 'right' }}>
        <Space>
          <Button onClick={onCancel}>取消</Button>
          <Button type="primary" onClick={() => onSave(rows)}>确定</Button>
        </Space>
      </div>
    </div>
  )
}
