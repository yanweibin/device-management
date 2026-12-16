import React, { useState, useEffect, forwardRef, useImperativeHandle, useMemo } from 'react'
import {
  Form, Input, Select, DatePicker, Button, Space, Row, Col,
  Table, Popconfirm, message, TimePicker, AutoComplete, Tag, Tooltip, Tabs, Image
} from 'antd'
import { PlusOutlined, DeleteOutlined, ClockCircleOutlined, UploadOutlined, LoadingOutlined, CheckCircleOutlined } from '@ant-design/icons'
import { craneUsageApi } from '../../api/craneUsage'
import { useFieldOptions } from '../../contexts/FieldOptionContext'
import dayjs from 'dayjs'
import PasteImageUpload from './PasteImageUpload'
import useSettlementPeriods from '../../hooks/useSettlementPeriods'
import { calculate } from '../../utils/settlementPeriodCalculator'
import { DEFAULT_SETTLEMENT_CONFIG } from '../../utils/constants'
import CraneUsageSettlementPeriodList from './CraneUsageSettlementPeriodList'
import CraneUsageSummary from './CraneUsageSummary'

/**
 * 使用时段明细列宽常量（用于外层 Modal 自适应宽度计算）
 */
export const SESSION_COLUMN_WIDTHS = {
  operator: 110,
  workshop: 130,
  content: 170,
  startTime: 100,
  endTime: 100,
  duration: 65,
  startPhoto: 80,
  endPhoto: 80,
  deleteAction: 45,
}

const resolvePhotoUrl = (url) => {
  if (!url) return ''
  if (url.startsWith('http')) return url
  return window.location.origin + url
}

const fmtTime = (value) => (value ? value.format('HH:mm') : '—')

/**
 * 吊车使用记录表单（新增 / 修改 / 查看 复用）
 *
 * props:
 *  - recordId: 记录 id（查看/修改时传入，新增为 null）
 *  - readOnly: 查看态（禁用所有输入）
 *  - onSubmit: (payload) => void  —— payload 含表头字段 + sessions
 *  - onCancel: () => void
 */
const CraneUsageForm = forwardRef(function CraneUsageForm({ recordId, readOnly, onSubmit, onCancel }, ref) {
  const [form] = Form.useForm()
  const [messageApi, contextHolder] = message.useMessage()
  const { getOptions } = useFieldOptions()

  const {
    periods: settlementPeriods,
    computing: computingPeriods,
    warnings: periodWarnings,
    compute: computePeriods,
    clear: clearPeriods,
  } = useSettlementPeriods()

  const [loading, setLoading] = useState(false)
  const [sessions, setSessions] = useState([])
  const [commonLicenses, setCommonLicenses] = useState([])
  const [activeTab, setActiveTab] = useState('basic')
  const [workOrderUrls, setWorkOrderUrls] = useState([])
  const [extractingKeys, setExtractingKeys] = useState(new Set())
  const [recordDetail, setRecordDetail] = useState(null)

  const workshopOptions = getOptions('maintenance.workshop') || []
  const workshopMap = useMemo(
    () => Object.fromEntries(workshopOptions.map(o => [o.value, o.label])),
    [workshopOptions]
  )

  useImperativeHandle(ref, () => ({
    submit: () => form.submit()
  }))

  // 加载常用车牌（历史去重）
  useEffect(() => {
    craneUsageApi.commonLicenses({ limit: 50 })
      .then(res => setCommonLicenses(res.data || []))
      .catch(() => {})
  }, [])

  // 加载编辑/查看数据
  useEffect(() => {
    clearPeriods()
    if (recordId) {
      setLoading(true)
      craneUsageApi.getRecord(recordId).then(res => {
        const d = res.data
        if (d) {
          form.setFieldsValue({
            useDate: d.useDate ? dayjs(d.useDate) : undefined,
            plateNo: d.plateNo || undefined,
            spec: d.spec || undefined,
            remark: d.remark || undefined,
          })
          const sessionModels = (d.sessions || []).map((s, i) => ({
            key: `existing-${s.id || i}`,
            id: s.id,
            operator: s.operator || undefined,
            workshop: s.workshop || d.workshop || undefined,
            content: s.content || undefined,
            startTime: s.startTime ? dayjs(s.startTime, 'HH:mm') : null,
            endTime: s.endTime ? dayjs(s.endTime, 'HH:mm') : null,
            durationHours: s.durationHours != null ? Number(s.durationHours) : undefined,
            startPhotoUrl: s.startPhotoUrl || undefined,
            endPhotoUrl: s.endPhotoUrl || undefined,
            workOrderUrl: s.workOrderUrl || undefined,
          }))
          setSessions(sessionModels)
          setRecordDetail(d)
          if (sessionModels.length > 0) {
            computePeriods(sessionModels)
          }
          // 初始化作业单附件（所有结算时段共享同一组 URL）
          const firstPeriod = (d.settlementPeriods || [])[0]
          setWorkOrderUrls(firstPeriod?.workOrderUrls || [])
        }
      }).finally(() => setLoading(false))
    } else {
      form.resetFields()
      setSessions([])
      setWorkOrderUrls([])
      setRecordDetail(null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recordId])

  // ===== 时段子表操作 =====

  const addSession = () => {
    setSessions(prev => [...prev, {
      key: `new-${Date.now()}`,
      id: undefined,
      operator: undefined,
      workshop: undefined,
      content: undefined,
      startTime: null,
      endTime: null,
      startPhotoUrl: undefined,
      endPhotoUrl: undefined,
      workOrderUrl: undefined,
    }])
  }

  const removeSession = (key) => {
    setSessions(prev => prev.filter(s => s.key !== key))
  }

  const updateSession = (key, field, value) => {
    setSessions(prev => prev.map(s => (s.key === key ? { ...s, [field]: value } : s)))
  }

  // 自动填充时间：从开始/结束照片 OCR 提取时间水印
  const handleAutoFillTime = async (key, startUrl, endUrl) => {
    setExtractingKeys(prev => new Set([...prev, key]))
    const hideMsg = messageApi.loading('正在识别照片中的时间水印...', 0)
    try {
      const [startRes, endRes] = await Promise.all([
        craneUsageApi.extractTime(startUrl),
        craneUsageApi.extractTime(endUrl),
      ])
      hideMsg()
      const startTime = startRes?.data?.time
      const endTime = endRes?.data?.time
      if (startTime) updateSession(key, 'startTime', dayjs(startTime, 'HH:mm'))
      if (endTime) updateSession(key, 'endTime', dayjs(endTime, 'HH:mm'))
      if (startTime || endTime) {
        messageApi.success(
          `时间已自动填充${startTime ? '：开始 ' + startTime : ''}${endTime ? '，结束 ' + endTime : ''}`
        )
      } else {
        messageApi.warning('未能识别到有效时间')
      }
    } catch (e) {
      hideMsg()
      const msg = e?.response?.data?.message || e?.message || '识别失败'
      messageApi.error('时间提取失败：' + msg)
    } finally {
      setExtractingKeys(prev => {
        const next = new Set(prev)
        next.delete(key)
        return next
      })
    }
  }

  // 即时计算时长（仅展示，后端入库时重算）
  const calcDuration = (start, end) => {
    if (!start || !end) return null
    const mins = end.diff(start, 'minute')
    if (mins < 0) return null
    return Math.round((mins / 60) * 10) / 10 // 分钟 -> 小时，1 位小数
  }

  // 文本单元格统一换行样式
  const textCellWrapStyle = { whiteSpace: 'normal', wordBreak: 'break-all' }

  // ===== 结算时段 =====

  const handleComputeSettlement = async () => {
    if (sessions.length === 0) {
      messageApi.warning('请先添加使用时段')
      return
    }
    await computePeriods(sessions)
    setActiveTab('settlement')
  }

  // ===== 提交 =====

  const handleFinish = async () => {
    try {
      const values = await form.validateFields()

      const validSessions = []
      for (const s of sessions) {
        if (!s.startTime || !s.endTime) {
          messageApi.error('请完整填写每个使用时段的开始与结束时间')
          return
        }
        if (s.startTime.isAfter(s.endTime)) {
          messageApi.error('结束时间须不早于开始时间')
          return
        }
        if (!s.operator || String(s.operator).trim() === '') {
          messageApi.error('请填写每个使用时段的负责人')
          return
        }
        validSessions.push({
          startTime: s.startTime.format('HH:mm'),
          endTime: s.endTime.format('HH:mm'),
          operator: s.operator || null,
          workshop: s.workshop || null,
          content: s.content || null,
          startPhotoUrl: s.startPhotoUrl || null,
          endPhotoUrl: s.endPhotoUrl || null,
          workOrderUrl: s.workOrderUrl || null,
          sortOrder: validSessions.length,
        })
      }
      if (validSessions.length === 0) {
        messageApi.error('至少填写一个使用时段')
        return
      }

      // 将 workOrderUrls 展开成按 sequenceNo 的 map
      // 使用结算计算器确保与后端算法一致，不依赖可能过期的 settlementPeriods 状态
      const calcResult = calculate(validSessions, DEFAULT_SETTLEMENT_CONFIG)
      const swOrders = {}
      calcResult.periods.forEach(p => {
        swOrders[p.sequenceNo] = workOrderUrls
      })

      const firstSession = validSessions[0]
      const payload = {
        useDate: values.useDate ? values.useDate.format('YYYY-MM-DD') : null,
        plateNo: values.plateNo || null,
        workshop: firstSession?.workshop || null,
        spec: values.spec || null,
        remark: values.remark || null,
        sessions: validSessions,
        settlementWorkOrders: swOrders,
      }
      onSubmit(payload)
    } catch (e) {
      if (e?.errorFields) return // 表单校验错误
      messageApi.error(e?.message || '提交失败')
    }
  }

  const sessionColumns = [
    {
      title: '负责人',
      width: SESSION_COLUMN_WIDTHS.operator,
      onCell: () => ({ style: textCellWrapStyle }),
      render: (_, r) => (
        <Input
          value={r.operator}
          onChange={(e) => updateSession(r.key, 'operator', e.target.value)}
          disabled={readOnly}
          style={{ width: '100%' }}
          placeholder="负责人"
        />
      )
    },
    {
      title: '使用部门',
      width: SESSION_COLUMN_WIDTHS.workshop,
      onCell: () => ({ style: textCellWrapStyle }),
      render: (_, r) => (
        <Select
          value={r.workshop}
          onChange={(v) => updateSession(r.key, 'workshop', v)}
          disabled={readOnly}
          options={workshopOptions}
          showSearch
          allowClear
          placeholder="选择使用部门"
          style={{ width: '100%' }}
          filterOption={(input, option) =>
            (option?.label ?? '').toLowerCase().includes((input || '').toLowerCase())}
        />
      )
    },
    {
      title: '使用内容',
      width: SESSION_COLUMN_WIDTHS.content,
      onCell: () => ({ style: textCellWrapStyle }),
      render: (_, r) => {
        if (readOnly) {
          return r.content ? <span>{r.content}</span> : <span style={{ color: '#bbb' }}>—</span>
        }
        return (
          <Input.TextArea
            value={r.content}
            onChange={(e) => updateSession(r.key, 'content', e.target.value)}
            disabled={readOnly}
            style={{ width: '100%', resize: 'none' }}
            placeholder="简述本次使用内容"
            autoSize={{ minRows: 1 }}
          />
        )
      }
    },
    {
      title: '开始时间',
      width: SESSION_COLUMN_WIDTHS.startTime,
      onCell: () => ({ style: textCellWrapStyle }),
      render: (_, r) => (
        <TimePicker
          value={r.startTime}
          format="HH:mm"
          onChange={(v) => updateSession(r.key, 'startTime', v)}
          disabled={readOnly}
          style={{ width: '100%' }}
          placeholder="开始"
        />
      )
    },
    {
      title: '结束时间',
      width: SESSION_COLUMN_WIDTHS.endTime,
      onCell: () => ({ style: textCellWrapStyle }),
      render: (_, r) => (
        <TimePicker
          value={r.endTime}
          format="HH:mm"
          onChange={(v) => updateSession(r.key, 'endTime', v)}
          disabled={readOnly}
          style={{ width: '100%' }}
          placeholder="结束"
        />
      )
    },
    {
      title: '时长',
      width: SESSION_COLUMN_WIDTHS.duration,
      align: 'center',
      onCell: () => ({ style: textCellWrapStyle }),
      render: (_, r) => {
        const d = calcDuration(r.startTime, r.endTime)
        return d != null ? <Tag color="blue">{d}h</Tag> : <span style={{ color: '#bbb' }}>—</span>
      }
    },
    {
      title: '开始照片',
      width: SESSION_COLUMN_WIDTHS.startPhoto,
      align: 'center',
      render: (_, r) => (
        <PasteImageUpload
          value={r.startPhotoUrl}
          onChange={(v) => updateSession(r.key, 'startPhotoUrl', v)}
          disabled={readOnly}
          height={60}
        />
      )
    },
    {
      title: '结束照片',
      width: SESSION_COLUMN_WIDTHS.endPhoto,
      align: 'center',
      render: (_, r) => (
        <PasteImageUpload
          value={r.endPhotoUrl}
          onChange={(v) => updateSession(r.key, 'endPhotoUrl', v)}
          disabled={readOnly}
          height={60}
        />
      )
    },
    {
      title: '',
      width: 42,
      align: 'center',
      render: (_, r) => {
        if (readOnly) return null
        const disabled = !r.startPhotoUrl || !r.endPhotoUrl
        const isExtracting = extractingKeys.has(r.key)
        return (
          <Tooltip title={disabled ? '请先上传开始照片和结束照片' : '从照片水印自动填充时间'}>
            <Button
              type="text"
              size="small"
              icon={isExtracting ? <LoadingOutlined spin /> : <ClockCircleOutlined />}
              disabled={disabled || isExtracting}
              onClick={() => handleAutoFillTime(r.key, r.startPhotoUrl, r.endPhotoUrl)}
              style={{ color: disabled ? undefined : '#1677ff' }}
            />
          </Tooltip>
        )
      }
    },
    {
      title: '',
      width: SESSION_COLUMN_WIDTHS.deleteAction,
      align: 'center',
      render: (_, r) => !readOnly && (
        <Tooltip title="删除">
          <Popconfirm title="确定删除该时段？" onConfirm={() => removeSession(r.key)}>
            <Button type="text" danger size="small" icon={<DeleteOutlined />} />
          </Popconfirm>
        </Tooltip>
      )
    }
  ]

  const photoThumb = (url, label) => {
    if (!url) return <span style={{ color: '#bbb', fontSize: 12 }}>{label}—</span>
    return (
      <Tooltip title={label}>
        <Image
          src={resolvePhotoUrl(url)}
          width={36}
          height={36}
          style={{ objectFit: 'cover', borderRadius: 4 }}
          preview={{ src: resolvePhotoUrl(url) }}
        />
      </Tooltip>
    )
  }

  const photoColumns = [
    {
      title: '时段',
      width: 160,
      render: (_, r) => `${fmtTime(r.startTime)} ~ ${fmtTime(r.endTime)}`,
    },
    {
      title: '开始照片',
      width: 90,
      render: (_, r) => photoThumb(r.startPhotoUrl, '开始'),
    },
    {
      title: '结束照片',
      width: 90,
      render: (_, r) => photoThumb(r.endPhotoUrl, '结束'),
    },
  ]

  const tabItems = [
    {
      key: 'basic',
      label: '基本信息',
      children: (
        <>
          <Row gutter={16}>
            <Col span={8}>
              <Form.Item
                name="useDate"
                label="使用日期"
                rules={[{ required: true, message: '请选择使用日期' }]}
              >
                <DatePicker style={{ width: '100%' }} format="YYYY-MM-DD" placeholder="选择日期" />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item
                name="plateNo"
                label="车牌号"
                rules={[{ required: true, message: '请输入或选择车牌号' }]}
              >
                <AutoComplete
                  options={commonLicenses.map(p => ({ value: p, label: p }))}
                  placeholder="输入或选择历史车牌"
                  filterOption={(input, option) =>
                    (option?.value || '').toLowerCase().includes((input || '').toLowerCase())}
                />
              </Form.Item>
            </Col>
            <Col span={8}>
              <Form.Item name="spec" label="规格">
                <Input placeholder="选填，如 25t" />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={16}>
            <Col span={24}>
              <Form.Item name="remark" label="备注">
                <Input placeholder="选填，约 20 字以内" maxLength={50} />
              </Form.Item>
            </Col>
          </Row>
        </>
      ),
    },
    {
      key: 'sessions',
      label: '使用时段',
      children: (
        <>
          <div className="emergency-section-title">
            使用时段明细
            <span className="section-title-extra">
              {!readOnly && (
                <Button type="link" size="small" icon={<PlusOutlined />} onClick={addSession}>
                  添加时段
                </Button>
              )}
            </span>
          </div>
          <Table
            rowKey="key"
            columns={sessionColumns}
            dataSource={sessions}
            pagination={false}
            size="small"
            bordered
            loading={loading}
            locale={{ emptyText: readOnly ? '暂无时段明细' : '暂未添加使用时段，点击"添加时段"录入' }}
            style={{ marginBottom: 8 }}
          />
        </>
      ),
    },
    {
      key: 'settlement',
      label: '结算时段',
      children: (
        <div>
          <div style={{ marginBottom: 12 }}>
            <Button
              type="primary"
              icon={<ClockCircleOutlined />}
              loading={computingPeriods}
              disabled={readOnly || sessions.length === 0}
              onClick={handleComputeSettlement}
            >
              计算结算时段
            </Button>
            <span style={{ marginLeft: 12, color: '#888', fontSize: 12 }}>
              按半天分组，午休不计入 2 小时间隔判断
            </span>
          </div>
          <CraneUsageSettlementPeriodList
            periods={settlementPeriods}
            loading={computingPeriods}
            warnings={periodWarnings}
            readOnly={readOnly}
          />
          {!readOnly && (
            <>
              <div style={{
                marginTop: 16,
                padding: '12px 16px',
                border: '1px solid #f0f0f0',
                borderRadius: 6,
                background: '#fafafa'
              }}>
                <div style={{ fontWeight: 600, marginBottom: 8, fontSize: 13 }}>
                  <UploadOutlined style={{ marginRight: 6 }} />作业单附件
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
                  {workOrderUrls.map((url, i) => (
                    <div key={i} style={{ position: 'relative' }}>
                      <Image
                        src={resolvePhotoUrl(url)}
                        width={48}
                        height={48}
                        style={{ objectFit: 'cover', borderRadius: 4, border: '1px solid #d9d9d9' }}
                        preview={{ src: resolvePhotoUrl(url) }}
                      />
                      <Button
                        type="text"
                        size="small"
                        danger
                        icon={<DeleteOutlined />}
                        style={{ position: 'absolute', top: -6, right: -6, background: '#fff', borderRadius: 10 }}
                        onClick={() => setWorkOrderUrls(prev => prev.filter((_, idx) => idx !== i))}
                      />
                    </div>
                  ))}
                </div>
                <PasteImageUpload
                  value={null}
                  onChange={(newUrl) => {
                    if (newUrl) setWorkOrderUrls(prev => [...prev, newUrl])
                  }}
                  disabled={readOnly}
                  height={48}
                />
              </div>
            </>
          )}
        </div>
      ),
    },
    {
      key: 'photos',
      label: '照片附件',
      children: (
        <>
          <div className="emergency-section-title">照片附件汇总</div>
          <Table
            rowKey="key"
            columns={photoColumns}
            dataSource={sessions}
            pagination={false}
            size="small"
            bordered
            loading={loading}
            locale={{ emptyText: '暂无照片附件' }}
          />
          <div style={{ marginTop: 8, color: '#888', fontSize: 12 }}>
            提示：如需编辑照片，请返回「使用时段」页签进行操作。
          </div>
        </>
      ),
    },
  ]

  return (
    <>
      {readOnly && <CraneUsageSummary record={recordDetail} workshopMap={workshopMap} />}
      <Form
        form={form}
        layout="vertical"
        style={{ marginTop: 16 }}
        onFinish={handleFinish}
        disabled={readOnly}
      >
        <Tabs activeKey={activeTab} onChange={setActiveTab} items={tabItems} />
      </Form>
      {contextHolder}
    </>
  )
})

export default CraneUsageForm
