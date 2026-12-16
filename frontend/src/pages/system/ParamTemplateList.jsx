import React, { useEffect, useState, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Card, Table, Button, Input, Space, Tag, Modal, Form,
  Select, Switch, InputNumber, App, Popconfirm, Tooltip,
  Divider, Alert, Row, Col, Upload, TreeSelect
} from 'antd'
import {
  PlusOutlined, SearchOutlined, EditOutlined, DeleteOutlined,
  ReloadOutlined, ImportOutlined, MinusCircleOutlined,
  DownloadOutlined, FileExcelOutlined, ExpandOutlined, CompressOutlined
} from '@ant-design/icons'
import { paramTemplateApi, deviceCategoryApi, fieldOptionApi } from '../../api'
import { useFileIntake } from '../../hooks/useFileIntake'
import { useFieldOptions } from '../../contexts/FieldOptionContext'
import ParamTreeView from '../equipment/ParamTreeView'
import { useAuth } from '../../contexts/AuthContext'

const { Option } = Select

export default function ParamTemplateList() {
  const { hasPermission } = useAuth()
  const canCreate = hasPermission('param_templates:create')
  const canUpdate = hasPermission('param_templates:update')
  const canDelete = hasPermission('param_templates:delete')
  const canImport = hasPermission('param_templates:import')
  const canExport = hasPermission('param_templates:export')
  const navigate = useNavigate()
  const { message } = App.useApp()
  const [data, setData] = useState([])
  const [loading, setLoading] = useState(false)
  const [total, setTotal] = useState(0)
  const [current, setCurrent] = useState(1)
  const [pageSize, setPageSize] = useState(1000)
  const [keyword, setKeyword] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [groupFilter, setGroupFilter] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const [editingRecord, setEditingRecord] = useState(null)
  const [standardCategoryMode, setStandardCategoryMode] = useState('tree') // 'tree' | 'input'
  const [form] = Form.useForm()
  const [categoryOptions, setCategoryOptions] = useState([])
  const [groupOptions, setGroupOptions] = useState([])
  const [paramTypeOptions, setParamTypeOptions] = useState([])
  const [standardCategoryTree, setStandardCategoryTree] = useState([])
  const watchedParamType = Form.useWatch('paramType', form)
  const watchedEnumValues = Form.useWatch('enumValues', form)

  // 删除引用检查
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleteRefInfo, setDeleteRefInfo] = useState(null)
  const [deleteLoading, setDeleteLoading] = useState(false)

  // 批量添加（连续创建模式）
  const [continuousMode, setContinuousMode] = useState(false)

  // Excel 导入
  const [importLoading, setImportLoading] = useState(false)
  const fileInputRef = useRef()

  const loadData = async (page = 1, size = pageSize) => {
    setLoading(true)
    try {
      const res = await paramTemplateApi.page({
        page, pageSize: size,
        category: categoryFilter || undefined,
        paramGroup: groupFilter || undefined,
        keyword: keyword || undefined
      })
      const pageData = res.data || {}
      setData(pageData.records || [])
      setTotal(pageData.total || 0)
      setCurrent(pageData.current || 1)
    } catch {
      message.error('加载参数模板失败')
    } finally {
      setLoading(false)
    }
  }

  // 从全局缓存同步字段库选项
  const { getOptions, refresh } = useFieldOptions()

  // 组件挂载时主动刷新字段库缓存，确保新增的选项（如参数分组）立即可见
  useEffect(() => { refresh() }, [refresh])

  // 当 rawOptions 变化时同步本地状态
  useEffect(() => {
    setCategoryOptions(getOptions('equipment.category'))
    setGroupOptions(getOptions('equipment.param_group'))
    setParamTypeOptions(getOptions('equipment.param_type'))
  }, [getOptions])

  // 加载标准类型树，用于 standardCategoryCode 下拉
  useEffect(() => {
    deviceCategoryApi.getTree().then(res => {
      const formatTree = (nodes) => (nodes || []).map(n => ({
        value: n.code, title: n.name,
        children: n.children ? formatTree(n.children) : undefined
      }))
      setStandardCategoryTree(formatTree(res.data))
    }).catch(() => {})
  }, [])

  useEffect(() => { loadData() }, [])

  const handleSearch = () => { setCurrent(1); loadData(1) }
  const handleReset = () => {
    setKeyword(''); setCategoryFilter(''); setGroupFilter(''); setCurrent(1); loadData(1)
  }

  const openModal = (record = null, isContinuous = false) => {
    setEditingRecord(record)
    setContinuousMode(isContinuous)
    if (record && record.id) {
      // 编辑模式
      form.setFieldsValue(record)
      // 表格类型：回填列定义
      if (record.paramType === 'table' && record.designValue) {
        try { form.setFieldValue('tableColumns', JSON.parse(record.designValue).columns || []) } catch {}
      }
      // 编辑枚举型模板时，通过 API 直接加载枚举值（不能用缓存，动态创建的字段码不在初始批量加载中）
      if (record.paramType === 'enum' && record.enumFieldCode) {
        fieldOptionApi.getOptionsByField(record.enumFieldCode).then(res => {
          const opts = res.data || []
          if (opts.length > 0) {
            form.setFieldValue('enumValues', opts.map(o => o.label || o.value))
          } else {
            form.setFieldValue('enumValues', undefined)
          }
        }).catch(() => form.setFieldValue('enumValues', undefined))
      } else {
        form.setFieldValue('enumValues', undefined)
      }
    } else {
      // 新增模式（record 可能为 null 或只包含预填字段的伪记录）
      form.resetFields()
      form.setFieldsValue({
        paramType: 'text', isCritical: false, enabled: true, sortOrder: 0,
        ...(record || {})  // 合并预填值（如 paramGroup）
      })
      setEditingRecord(null) // 确保为新增模式
    }
    setModalOpen(true)
  }

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields()
      // 表格类型：保存列定义 JSON
      if (values.paramType === 'table' && values.tableColumns?.length) {
        values.designValue = JSON.stringify({ columns: values.tableColumns })
      }
      // 清理：非枚举类型去掉枚举值；tags模式字段取第一个值
      if (values.paramType !== 'enum') values.enumValues = null
      if (Array.isArray(values.paramGroup)) values.paramGroup = values.paramGroup[0] || ''
      // 自动将新参数分组写入字段库
      if (values.paramGroup && !groupOptions.some(o => o.value === values.paramGroup || o.label === values.paramGroup)) {
        try {
          await fieldOptionApi.addOption('equipment.param_group', { value: values.paramGroup, label: values.paramGroup, sortOrder: 0 })
          refresh()
        } catch { /* 静默失败，不影响模板保存 */ }
      }
      // 保存表格列定义（用完后会被 delete，先缓存）
      const savedTableColumns = values.tableColumns
      Object.keys(values).forEach(k => { if (values[k] === undefined) delete values[k] })
      delete values.tableColumns // 仅前端UI用，不发送
      if (values.paramType === 'number' && values.upperLimit != null && values.lowerLimit != null) {
        if (values.upperLimit <= values.lowerLimit) {
          message.error('报警上限必须大于报警下限')
          return
        }
      }
      if (editingRecord) {
        await paramTemplateApi.update(editingRecord.id, values)
        message.success('修改成功')
      } else {
        await paramTemplateApi.create(values)
        if (continuousMode) {
          message.success(`已新增「${values.paramKey}」，可继续添加`)
          const nextSortOrder = (values.sortOrder || 0) + 1
          const nextParamType = values.paramType || 'text'
          const reset = {
            paramKey: '', unit: '',
            upperLimit: null, lowerLimit: null, isCritical: false,
            sortOrder: nextSortOrder, remark: '',
            paramType: nextParamType, // 继承类型
          }
          // 按类型继承相关属性
          if (nextParamType === 'table') {
            reset.designValue = values.designValue
            reset.tableColumns = savedTableColumns || []
            reset.enumValues = null
          } else if (nextParamType === 'enum') {
            reset.enumFieldCode = values.enumFieldCode
            reset.enumValues = values.enumValues ? [...values.enumValues] : []
            reset.designValue = ''
            reset.tableColumns = []
          } else {
            reset.designValue = ''
            reset.enumValues = null
            reset.tableColumns = []
          }
          form.setFieldsValue(reset)
          // Form.List 需要单独处理
          if (nextParamType === 'table') {
            form.setFieldValue('tableColumns', savedTableColumns || [])
          } else {
            form.setFieldValue('tableColumns', undefined)
          }
          loadData(current)
          return
        }
        message.success('新增成功')
      }
      setModalOpen(false)
      loadData(current)
    } catch {
      message.error('操作失败')
    }
  }

  // R2: 删除模板时检查引用
  const handleDeleteClick = async (record) => {
    Modal.confirm({
      title: `删除参数「${record.paramKey}」`,
      content: '确定删除该条参数模板？',
      okText: '确定删除',
      okType: 'danger',
      onOk: async () => {
        setDeleteTarget(record)
        setDeleteLoading(true)
        try {
          const res = await paramTemplateApi.getRefCount(record.id)
          const info = res.data || { count: 0 }
          if (info.count > 0) {
            setDeleteRefInfo(info)
            setDeleteConfirmOpen(true)
          } else {
            await doDelete(record.id, false)
          }
        } catch {
          message.error('操作失败')
        } finally {
          setDeleteLoading(false)
        }
      }
    })
  }

  const doDelete = async (id, force) => {
    try {
      await paramTemplateApi.delete(id, force)
      message.success(force ? '已强制删除并清除关联参数' : '删除成功')
      setDeleteConfirmOpen(false)
      setDeleteTarget(null)
      setDeleteRefInfo(null)
      loadData(current)
    } catch (err) {
      message.error(err?.response?.data?.message || '删除失败')
    }
  }

  // 按分组删除
  const handleDeleteGroup = (groupNode) => {
    Modal.confirm({
      title: `删除分组「${groupNode.label}」`,
      content: `将删除该分组下 ${groupNode.paramCount} 条参数模板，确定删除？`,
      okText: '确认删除',
      okType: 'danger',
      onOk: async () => {
        if (groupNode.key === 'sc-__unclassified__') {
          await paramTemplateApi.deleteByGroup('__null__', '')
        } else {
          await paramTemplateApi.deleteByGroup(groupNode.standardCategoryCode || '', groupNode.fullPath)
        }
        message.success(`已删除 ${groupNode.paramCount} 条参数`)
        loadData()
      }
    })
  }

  // 批量添加
  const openBatchModal = () => {
    openModal(null, true)
  }

  // Excel 导入
  const handleDownloadTemplate = async () => {
    try {
      const blob = await paramTemplateApi.downloadTemplate()
      // 验证 blob 是否有效
      if (!blob || blob.size === 0) {
        message.warning('模板文件为空，请联系管理员检查服务端配置')
        return
      }
      // 确保 Blob 有正确的 MIME 类型（Vite 代理可能丢失 Content-Type）
      const xlsxBlob = blob.type
        ? blob
        : new Blob([blob], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
      const url = window.URL.createObjectURL(xlsxBlob)
      const link = document.createElement('a')
      link.href = url
      link.download = '参数模板导入模板.xlsx'
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      window.URL.revokeObjectURL(url)
      message.success('模板下载成功')
    } catch (err) {
      console.error('下载模板失败:', err)
      message.error('下载模板失败，请稍后重试')
    }
  }

  const { validateFiles } = useFileIntake({
    acceptExts: ['.xlsx', '.xls'],
    maxSize: 20 * 1024 * 1024,
    typeErrorMsg: '仅支持 .xlsx / .xls 格式文件',
    sizeErrorMsg: '文件不能超过 {max}',
  })

  const handleImportExcel = async (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const { errors } = validateFiles([file])
    if (errors.length) { errors.forEach(err => message.error(err)); e.target.value = ''; return }
    setImportLoading(true)
    try {
      const res = await paramTemplateApi.importExcel(file)
      const result = res.data || {}
      if (result.fail > 0) {
        Modal.warning({
          title: `导入完成：成功 ${result.success}，失败 ${result.fail}`,
          content: (
            <div style={{ maxHeight: 300, overflow: 'auto' }}>
              {(result.messages || []).map((m, i) => (
                <div key={i} style={{ fontSize: 12, color: '#555', marginBottom: 4 }}>{m}</div>
              ))}
            </div>
          ),
          width: 600
        })
      } else {
        message.success(`成功导入 ${result.success} 条参数模板`)
      }
      loadData(1)
    } catch (err) {
      message.error(err?.response?.data?.message || '导入失败')
    } finally {
      setImportLoading(false)
      e.target.value = ''
    }
  }

  const renderParamContentForTree = (p) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 0, fontSize: 12 }}>
      {/* 参数名称 */}
      <span style={{ fontWeight: 500, minWidth: 90, whiteSpace: 'nowrap' }}>
        {p.paramKey}
      </span>

      {/* 标准编码 */}
      {p.standardCategoryCode && (
        <Tag color="blue" style={{ fontSize: 10, padding: '0 3px', lineHeight: '14px', margin: 0, flexShrink: 0 }}>
          {p.standardCategoryCode}
        </Tag>
      )}

      {/* 类型 */}
      <Tag style={{ fontSize: 10, padding: '0 3px', lineHeight: '14px', margin: 0 }}>
        {p.paramType || 'text'}
      </Tag>

      {/* 枚举来源 */}
      {p.enumFieldCode && (
        <Tag color="purple" style={{ fontSize: 10, padding: '0 3px', lineHeight: '14px', margin: 0 }}>
          枚举:{p.enumFieldCode}
        </Tag>
      )}

      {/* 单位 */}
      {p.unit && <span style={{ color: '#888', fontSize: 11 }}>{p.unit}</span>}

      {/* 关键参数 */}
      {p.isCritical && (
        <Tag color="red" style={{ fontSize: 10, padding: '0 3px', lineHeight: '14px', margin: 0 }}>关键</Tag>
      )}

      {/* 设计值 */}
      {p.designValue && (
        <span style={{ color: '#8c8c8c', fontSize: 11 }}>设计值:{p.designValue}</span>
      )}

      {/* 启/禁用 */}
      {p.enabled === false && (
        <Tag color="default" style={{ fontSize: 10, padding: '0 3px', lineHeight: '14px', margin: 0 }}>禁用</Tag>
      )}

      {/* 备注 */}
      {p.remark && (
        <Tooltip title={p.remark}>
          <span style={{ color: '#bbb', fontSize: 11, maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {p.remark}
          </span>
        </Tooltip>
      )}
    </div>
  )

  return (
    <div className="page-container">
      <Card style={{ marginBottom: 16, borderRadius: 8 }}>
        <Space wrap style={{ marginBottom: 12 }}>
          <Select placeholder="设备类别" allowClear style={{ width: 160 }}
            value={categoryFilter || undefined} onChange={v => setCategoryFilter(v || '')}
            options={categoryOptions} />
          <Select placeholder="参数分组" allowClear style={{ width: 140 }}
            value={groupFilter || undefined} onChange={v => setGroupFilter(v || '')}
            options={groupOptions} />
          <Input.Search placeholder="搜索参数名称" allowClear style={{ width: 220 }}
            value={keyword} onChange={e => setKeyword(e.target.value)} onSearch={handleSearch} />
          <Button type="primary" icon={<SearchOutlined />} onClick={handleSearch}>搜索</Button>
          <Button icon={<ReloadOutlined />} onClick={handleReset}>重置</Button>
          {canCreate && (
            <Button type="primary" icon={<PlusOutlined />} onClick={() => openModal(null, true)}>新增模板</Button>
          )}
          {canExport && (
            <Button icon={<DownloadOutlined />} onClick={handleDownloadTemplate}>下载模板</Button>
          )}
          {canImport && (
            <Button icon={<FileExcelOutlined />} loading={importLoading}
              onClick={() => fileInputRef.current?.click()}>
              Excel导入
            </Button>
          )}
          <input ref={fileInputRef} type="file" accept=".xlsx,.xls"
            style={{ display: 'none' }} onChange={handleImportExcel} />
        </Space>
        <div style={{ marginBottom: 12 }}>
          <ParamTreeView
            params={data}
            mode="manage"
            defaultExpandLevel={0}
            groupByStandardCode
            renderParamContent={renderParamContentForTree}
            onEdit={canUpdate ? (p) => openModal(p) : undefined}
            onDelete={canDelete ? (p) => handleDeleteClick(p) : undefined}
            onDeleteGroup={canDelete ? handleDeleteGroup : undefined}
            onAddParam={canCreate ? ({ fullPath, standardCode, isStandardCode }) => {
                const record = { standardCategoryCode: standardCode }
                if (!isStandardCode && fullPath && fullPath !== standardCode) {
                  record.paramGroup = fullPath.slice(fullPath.indexOf('>') + 1)
                }
                setStandardCategoryMode('input')
                openModal(record, true)
              } : undefined}
            emptyText="暂无参数模板数据"
          />
        </div>
        {total > 0 && (
          <div style={{ textAlign: 'center', padding: '12px 0', color: '#888', fontSize: 13 }}>
            共 {total} 条参数模板
          </div>
        )}
      </Card>

      {/* 新增/编辑弹窗 */}
      <Modal title={editingRecord && editingRecord.id ? '编辑参数模板' : '新增参数模板（连续创建）'}
        open={modalOpen} onOk={handleSubmit} onCancel={() => setModalOpen(false)}
        width={600} destroyOnHidden>
        <Form form={form} layout="horizontal" labelCol={{ span: 6 }} wrapperCol={{ span: 16 }}
          style={{ marginTop: 16 }}>
          {continuousMode && (
            <Alert message="连续创建模式：保存后标准类型和参数分组将保留，可快速添加多条模板" type="info" showIcon style={{ marginBottom: 12 }} />
          )}
          <Form.Item name="standardCategoryCode" label="标准类型" rules={[{ required: true, message: '请选择或输入标准类型' }]}>
            {standardCategoryMode === 'tree' ? (
              <TreeSelect
                treeData={standardCategoryTree}
                placeholder="选择标准设备类型"
                treeDefaultExpandAll
                showSearch treeNodeFilterProp="title"
              />
            ) : (
              <Input placeholder="直接输入标准类型，如：旋转电机/交流电机" />
            )}
          </Form.Item>
          <div style={{ marginTop: -16, marginBottom: 12, marginLeft: '25%' }}>
            <Button size="small" type="link" onClick={() => { setStandardCategoryMode(standardCategoryMode === 'tree' ? 'input' : 'tree'); form.setFieldValue('standardCategoryCode', undefined) }}>
              {standardCategoryMode === 'tree' ? '切换到手动输入' : '切换到树选择'}
            </Button>
          </div>
          <Form.Item name="paramKey" label="参数名称" rules={[{ required: true }]}>
            <Input placeholder="如：额定功率" />
          </Form.Item>
          <Form.Item name="paramGroup" label="参数分组" rules={[{ required: true }]}>
            <Select placeholder="选择或输入参数分组" options={groupOptions} mode="tags" maxCount={1} />
          </Form.Item>
          <Form.Item name="paramType" label="参数类型" rules={[{ required: true }]}>
            <Select placeholder="选择参数类型" options={paramTypeOptions} />
          </Form.Item>
          <Form.Item
            name="enumValues"
            label="枚举值"
            rules={watchedParamType === 'enum' ? [{ required: true, message: '请输入至少一个枚举值' }] : []}
          >
            <Select mode="tags" disabled={watchedParamType !== 'enum'}
              placeholder={watchedParamType === 'enum' ? '输入枚举值，按回车添加（如：风冷 → 回车 → 水冷 → 回车）' : '选择「枚举」参数类型后可输入'} />
          </Form.Item>

          {/* 表格类型：自定义多列 */}
          {watchedParamType === 'table' && (
            <Form.List name="tableColumns">
              {(fields, { add, remove }) => (
                <div style={{ border: '1px dashed #d9d9d9', borderRadius: 6, padding: '12px 12px 4px', marginBottom: 12 }}>
                  <div style={{ fontSize: 13, color: '#666', marginBottom: 8 }}>列定义（每一列可在设备上填入多行数据）</div>
                  {fields.map(({ key, name, ...restField }) => (
                    <Space key={key} align="baseline" style={{ display: 'flex', marginBottom: 8 }}>
                      <Form.Item {...restField} name={[name]} rules={[{ required: true, message: '请输入列名' }]} noStyle>
                        <Input placeholder="列名" style={{ width: 180 }} />
                      </Form.Item>
                      <MinusCircleOutlined style={{ color: '#ff4d4f' }} onClick={() => remove(name)} />
                    </Space>
                  ))}
                  <Button type="dashed" size="small" icon={<PlusOutlined />}
                    onClick={() => add()} style={{ marginBottom: 8 }}>添加列</Button>
                </div>
              )}
            </Form.List>
          )}
          <Form.Item name="unit" label="单位">
            <Input placeholder="如：kW、℃、MPa" />
          </Form.Item>
          <Form.Item name="isCritical" label="是否关键参数" valuePropName="checked">
            <Switch />
          </Form.Item>
          <Form.Item name="designValue" label="设计值">
            {watchedParamType === 'enum' && watchedEnumValues?.length > 0 ? (
              <Select placeholder="选择默认枚举值" allowClear
                options={(watchedEnumValues || []).map(v => ({ value: v, label: v }))} />
            ) : (
              <Input placeholder="设计值/额定值" />
            )}
          </Form.Item>
          <Form.Item name="upperLimit" label="报警上限">
            <InputNumber style={{ width: '100%' }} placeholder="仅数值型有效" />
          </Form.Item>
          <Form.Item name="lowerLimit" label="报警下限">
            <InputNumber style={{ width: '100%' }} placeholder="仅数值型有效" />
          </Form.Item>
          <Form.Item name="sortOrder" label="排序号">
            <InputNumber style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="remark" label="备注">
            <Input.TextArea rows={2} />
          </Form.Item>
          <Form.Item name="enabled" label="是否启用" valuePropName="checked">
            <Switch />
          </Form.Item>
        </Form>
      </Modal>

      {/* 删除确认弹窗（R2：引用检查） */}
      <Modal
        title="删除确认"
        open={deleteConfirmOpen}
        onCancel={() => { setDeleteConfirmOpen(false); setDeleteTarget(null); setDeleteRefInfo(null) }}
        footer={[
          <Button key="cancel" onClick={() => { setDeleteConfirmOpen(false); setDeleteTarget(null); setDeleteRefInfo(null) }}>
            取消
          </Button>,
          <Button key="delete" danger onClick={() => doDelete(deleteTarget?.id, true)}>
            强制删除（同步清除设备参数）
          </Button>
        ]}
        width={520}
      >
        {deleteRefInfo && (
          <div>
            <Alert
              message={`该模板已被 ${deleteRefInfo.count} 台设备引用`}
              description="强制删除将同步清除这些设备中的关联参数，此操作不可恢复。"
              type="warning"
              showIcon
              style={{ marginBottom: 16 }}
            />
            <div style={{ maxHeight: 200, overflow: 'auto', background: '#fafafa', padding: 12, borderRadius: 6 }}>
              <div style={{ fontSize: 13, fontWeight: 500, marginBottom: 8 }}>引用详情：</div>
              {(deleteRefInfo.details || []).slice(0, 10).map((d, i) => (
                <div key={i} style={{ fontSize: 12, color: '#555', marginBottom: 4 }}>
                  设备ID: {d.equipmentId} — {d.paramKey}: {d.paramValue || '-'}
                </div>
              ))}
              {(deleteRefInfo.details || []).length > 10 && (
                <div style={{ fontSize: 12, color: '#999' }}>... 等共 {deleteRefInfo.details.length} 条引用</div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
