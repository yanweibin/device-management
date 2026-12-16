import React, { useCallback, useEffect, useState } from 'react'
import {
  Card, Table, Button, Input, Space, DatePicker, Tag, message, Popconfirm, Tooltip
} from 'antd'
import {
  PlusOutlined, ReloadOutlined, EyeOutlined, EditOutlined, DeleteOutlined,
  DownloadOutlined, PrinterOutlined, WarningOutlined, PictureOutlined
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { kilnShellApi } from '../../api/kilnShell'
import KilnShellMeasureModal from './KilnShellMeasureModal'
import { requestToSections, downloadExcel, printHtml } from './kilnShellShared'
import { useAuth } from '../../contexts/AuthContext'

// ============================================================
// 窑筒体厚度测量 — 台账列表（首页）
// 只展示已录入的测量台账；录入 / 查看 / 编辑在弹窗中进行
// ============================================================
export default function KilnShellThicknessList() {
  const { hasPermission } = useAuth()
  const canCreate = hasPermission('inspection:create')
  const canUpdate = hasPermission('inspection:update')
  const canDelete = hasPermission('inspection:delete')
  const canExport = hasPermission('inspection:export')
  const [messageApi, contextHolder] = message.useMessage()

  const [data, setData] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [pagination, setPagination] = useState({ page: 1, pageSize: 20 })
  const [filters, setFilters] = useState({ drafter: '', dateRange: null })
  const [rowBusyId, setRowBusyId] = useState(null)
  const [selectedRowKeys, setSelectedRowKeys] = useState([])

  // 录入 / 查看弹窗
  const [modal, setModal] = useState({ open: false, mode: 'create', id: null })

  const loadData = useCallback(async (page = 1, pageSize = 20, f = filters) => {
    setLoading(true)
    try {
      const params = { page, pageSize }
      if (f.drafter) params.drafter = f.drafter
      if (f.dateRange && f.dateRange[0]) params.startDate = f.dateRange[0].format('YYYY-MM-DD')
      if (f.dateRange && f.dateRange[1]) params.endDate = f.dateRange[1].format('YYYY-MM-DD')
      const res = await kilnShellApi.list(params)
      setData(res.data || [])
      setTotal(res.total || 0)
      setPagination({ page, pageSize })
    } catch {
      setData([])
      setTotal(0)
    } finally {
      setLoading(false)
    }
  }, [filters])

  useEffect(() => { loadData(1, pagination.pageSize) /* eslint-disable-next-line */ }, [loadData])

  const handleSearch = () => loadData(1, pagination.pageSize)

  const handleReset = () => {
    const cleared = { drafter: '', dateRange: null }
    setFilters(cleared)
    loadData(1, pagination.pageSize, cleared)
  }

  const handleDelete = async (id) => {
    try {
      await kilnShellApi.delete(id)
      messageApi.success('已删除该条测量记录')
      const nextPage = data.length === 1 && pagination.page > 1 ? pagination.page - 1 : pagination.page
      loadData(nextPage, pagination.pageSize)
    } catch (e) {
      messageApi.error(e?.message || '删除失败')
    }
  }

  const handleBatchDelete = async () => {
    if (selectedRowKeys.length === 0) return
    try {
      await kilnShellApi.deleteBatch(selectedRowKeys)
      messageApi.success(`已删除 ${selectedRowKeys.length} 条测量记录`)
      setSelectedRowKeys([])
      loadData(1, pagination.pageSize)
    } catch (e) {
      messageApi.error(e?.message || '批量删除失败')
    }
  }

  /** 导出 / 打印：先取详情（含节段与测点），再生成文件 */
  const handleExportRow = async (record, forPrint) => {
    setRowBusyId(record.id)
    try {
      const res = await kilnShellApi.detail(record.id)
      const d = res.data || {}
      const sections = requestToSections(d.sections)
      const header = { drafter: d.drafter || '', measureDate: d.measureDate || '' }
      if (forPrint) {
        if (!printHtml({ sections, header, notes: d.notes || '' })) {
          messageApi.error('浏览器拦截了弹出窗口，请允许后重试')
        }
      } else {
        downloadExcel({
          sections, header, notes: d.notes || '',
          fileName: `窑筒体厚度测量_${(d.measureDate || '').replace(/-/g, '') || d.id}.xls`
        })
        messageApi.success('已导出 Excel')
      }
    } catch (e) {
      messageApi.error(e?.message || '导出失败')
    } finally {
      setRowBusyId(null)
    }
  }

  const columns = [
    {
      title: '序号', width: 64, align: 'center',
      render: (_, __, index) => (pagination.page - 1) * pagination.pageSize + index + 1
    },
    {
      title: '测量日期', dataIndex: 'measureDate', width: 120,
      render: v => v ? v : <span style={{ color: '#bfbfbf' }}>—</span>
    },
    {
      title: '制表人', dataIndex: 'drafter', width: 110,
      render: v => v || <span style={{ color: '#bfbfbf' }}>—</span>
    },
    { title: '节段数', dataIndex: 'sectionCount', width: 80, align: 'right', render: v => v ?? '—' },
    {
      title: '测点组（已填/总）', width: 130, align: 'right',
      render: (_, r) => (
        <span>
          <b style={{ color: r.filledGroupCount > 0 ? '#1677ff' : '#bfbfbf' }}>{r.filledGroupCount ?? 0}</b>
          <span style={{ color: '#8c8c8c' }}> / {r.groupCount ?? 0}</span>
        </span>
      )
    },
    {
      title: (
        <Tooltip title="磨损量超过原厚度 1/3 的测点组数">
          <span>磨损预警</span>
        </Tooltip>
      ),
      dataIndex: 'warnGroupCount', width: 100, align: 'right',
      render: v => v > 0
        ? <Tag color="red" icon={<WarningOutlined />}>{v} 组</Tag>
        : <span style={{ color: '#bfbfbf' }}>—</span>
    },
    {
      title: '异常增厚', dataIndex: 'negativeGroupCount', width: 100, align: 'right',
      render: v => v > 0 ? <Tag color="volcano">{v} 组</Tag> : <span style={{ color: '#bfbfbf' }}>—</span>
    },
    {
      title: (
        <Tooltip title="本条记录上传的现场检测图片张数（在「新增测量 / 编辑」弹窗里上传）">
          <span>图片</span>
        </Tooltip>
      ),
      dataIndex: 'photoCount', width: 84, align: 'right',
      render: v => v > 0
        ? <span style={{ color: '#1677ff' }}><PictureOutlined /> {v} 张</span>
        : <span style={{ color: '#bfbfbf' }}>—</span>
    },
    {
      title: '录入时间', dataIndex: 'createdAt', width: 160,
      render: v => v ? dayjs(v).format('YYYY-MM-DD HH:mm') : '—'
    },
    {
      title: '操作', width: 260, fixed: 'right',
      render: (_, record) => (
        <Space size="small">
          <Button type="link" size="small" icon={<EyeOutlined />}
            onClick={() => setModal({ open: true, mode: 'view', id: record.id })}>查看</Button>
          {canUpdate && (
            <Button type="link" size="small" icon={<EditOutlined />}
              onClick={() => setModal({ open: true, mode: 'edit', id: record.id })}>编辑</Button>
          )}
          {canExport && (
            <Tooltip title="导出为 Excel（.xls）">
              <Button type="link" size="small" icon={<DownloadOutlined />}
                loading={rowBusyId === record.id}
                onClick={() => handleExportRow(record, false)}>导出</Button>
            </Tooltip>
          )}
          <Button type="link" size="small" icon={<PrinterOutlined />}
            onClick={() => handleExportRow(record, true)}>打印</Button>
          {canDelete && (
            <Popconfirm title="确定删除该条测量记录及其全部测点数据？" onConfirm={() => handleDelete(record.id)}>
              <Button type="link" danger size="small">删除</Button>
            </Popconfirm>
          )}
        </Space>
      )
    }
  ]

  return (
    <div className="page-container">
      <Card style={{ borderRadius: 8 }}>
        <Space wrap style={{ marginBottom: 16, width: '100%', justifyContent: 'space-between' }}>
          <Space wrap>
            <Input
              placeholder="制表人"
              allowClear
              style={{ width: 160 }}
              value={filters.drafter}
              onChange={e => setFilters(f => ({ ...f, drafter: e.target.value }))}
              onPressEnter={handleSearch}
            />
            <DatePicker.RangePicker
              value={filters.dateRange}
              onChange={v => setFilters(f => ({ ...f, dateRange: v }))}
              style={{ width: 250 }}
              placeholder={['测量日期起', '测量日期止']}
            />
            <Button type="primary" icon={<ReloadOutlined />} onClick={handleSearch}>查询</Button>
            <Button onClick={handleReset}>重置</Button>
          </Space>
          {canCreate && (
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => setModal({ open: true, mode: 'create', id: null })}
            >
              新增测量
            </Button>
          )}
        </Space>

        {canDelete && selectedRowKeys.length > 0 && (
          <div style={{ marginBottom: 12 }}>
            <Space>
              <span>已选 {selectedRowKeys.length} 条</span>
              <Popconfirm
                title={`确定删除选中的 ${selectedRowKeys.length} 条记录及其全部测点？`}
                onConfirm={handleBatchDelete}
              >
                <Button danger size="small" icon={<DeleteOutlined />}>批量删除</Button>
              </Popconfirm>
            </Space>
          </div>
        )}

        <Table
          rowKey="id"
          size="middle"
          columns={columns}
          dataSource={data}
          loading={loading}
          scroll={{ x: 1250 }}
          rowSelection={canDelete ? { selectedRowKeys, onChange: setSelectedRowKeys } : undefined}
          onChange={(pag) => loadData(pag.current, pag.pageSize)}
          pagination={{
            current: pagination.page,
            pageSize: pagination.pageSize,
            total,
            showSizeChanger: true,
            showTotal: t => `共 ${t} 条测量记录`
          }}
          locale={{ emptyText: '暂无窑筒体测厚台账，点击右上角「新增测量」录入（磨损量超原厚度 1/3 的组会在列表中标红）' }}
        />
      </Card>

      <KilnShellMeasureModal
        open={modal.open}
        mode={modal.mode}
        recordId={modal.id}
        onClose={() => setModal(m => ({ ...m, open: false }))}
        onSaved={() => {
          setModal(m => ({ ...m, open: false }))
          loadData(modal.mode === 'create' ? 1 : pagination.page, pagination.pageSize)
        }}
      />

      {contextHolder}
    </div>
  )
}
