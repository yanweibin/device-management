import React, { useState } from 'react'
import { Modal, Button, Space, Alert, Table, Upload, message, Typography, Tag, App } from 'antd'
import { DownloadOutlined, ImportOutlined } from '@ant-design/icons'
import { useFileIntake } from '../../hooks/useFileIntake'

const { Text } = Typography

/**
 * 通用 Excel 批量导入弹窗（储气罐/安全阀/压力表共用）。
 * 流程：下载模板 → 上传预览（校验）→ 确认导入。
 *
 * @param open 是否打开
 * @param onClose 关闭回调
 * @param title 弹窗标题
 * @param api 对应设备的 api（需有 downloadTemplate / previewImport / executeImport）
 * @param templateName 模板文件名（.xlsx）
 * @param columns 预览表格列（不含「校验」列，组件会自动追加）
 * @param onImported 导入成功后的回调（刷新列表）
 */
export default function ImportModal({ open, onClose, title, api, templateName, columns, onImported }) {
  const [preview, setPreview] = useState(null)
  const [loading, setLoading] = useState(false)
  const [importing, setImporting] = useState(false)

  const close = () => { setPreview(null); onClose() }

  const handleDownload = async () => {
    try {
      const blob = await api.downloadTemplate()
      const url = window.URL.createObjectURL(new Blob([blob]))
      const link = document.createElement('a')
      link.href = url
      link.download = templateName
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      window.URL.revokeObjectURL(url)
    } catch (e) {
      message.error('下载模板失败')
    }
  }

  const { validateFiles } = useFileIntake({
    acceptExts: ['.xlsx', '.xls'],
    maxSize: 20 * 1024 * 1024,
    typeErrorMsg: '仅支持 .xlsx / .xls 格式文件',
    sizeErrorMsg: '文件不能超过 {max}',
  })

  const handleUpload = async (file) => {
    const { errors } = validateFiles([file])
    if (errors.length) { errors.forEach(e => message.error(e)); return false }
    setLoading(true)
    try {
      const res = await api.previewImport(file)
      setPreview(res.data || {})
    } catch (e) {
      message.error('解析文件失败：' + (e?.message || '未知错误'))
      setPreview(null)
    } finally {
      setLoading(false)
    }
    return false
  }

  const handleConfirm = async () => {
    if (!preview?.rows || preview.validRows === 0) {
      message.warning('没有可导入的有效数据')
      return
    }
    setImporting(true)
    try {
      const validRows = preview.rows.filter(r => r.valid)
      const res = await api.executeImport(validRows)
      const imported = res.data?.importedCount || 0
      message.success(`成功导入 ${imported} 条记录`)
      close()
      onImported?.()
    } catch (e) {
      message.error('导入失败：' + (e?.message || '未知错误'))
    } finally {
      setImporting(false)
    }
  }

  const validateColumn = {
    title: '校验', dataIndex: 'valid', width: 160,
    render: (valid, record) => valid
      ? <Tag color="success">通过</Tag>
      : <span>{record.errors?.map((e, i) => <Tag key={i} color="error">{e}</Tag>)}</span>
  }

  return (
    <Modal
      title={title}
      open={open}
      onCancel={close}
      footer={preview ? [
        <Button key="cancel" onClick={close}>取消</Button>,
        <Button key="import" type="primary" loading={importing} onClick={handleConfirm}
          disabled={!preview.validRows || preview.validRows === 0}>
          确认导入 ({preview.validRows || 0} 条)
        </Button>
      ] : null}
      width={900}
      destroyOnHidden
    >
      {!preview ? (
        <div style={{ textAlign: 'center', padding: 24 }}>
          <Alert
            message="导入说明"
            description={
              <div>
                <p>1. 下载导入模板，按模板格式填写数据，一行对应一条台账</p>
                <p>2. 带 * 号为必填项，日期格式为 yyyy-MM-dd</p>
                <p>3. 上传填写好的 Excel 文件进行预览和校验</p>
              </div>
            }
            type="info"
            style={{ marginBottom: 24, textAlign: 'left' }}
          />
          <Space direction="vertical" size="middle">
            <Button icon={<DownloadOutlined />} onClick={handleDownload}>下载导入模板</Button>
            <Upload accept=".xlsx,.xls" showUploadList={false} beforeUpload={handleUpload} maxCount={1}>
              <Button type="primary" icon={<ImportOutlined />} loading={loading}>选择 Excel 文件上传</Button>
            </Upload>
          </Space>
        </div>
      ) : (
        <div>
          <div style={{ marginBottom: 16, display: 'flex', gap: 24 }}>
            <div>总行数：<Text strong>{preview.totalRows}</Text></div>
            <div>有效行数：<Text strong style={{ color: '#52c41a' }}>{preview.validRows}</Text></div>
            <div>错误行数：<Text strong style={{ color: '#ff4d4f' }}>{preview.errorRows}</Text></div>
          </div>
          {preview.rows && preview.rows.length > 0 && (
            <Table
              rowKey="rowNum"
              dataSource={preview.rows}
              columns={[...columns, validateColumn]}
              size="small"
              scroll={{ y: 360 }}
              pagination={false}
            />
          )}
        </div>
      )}
    </Modal>
  )
}
