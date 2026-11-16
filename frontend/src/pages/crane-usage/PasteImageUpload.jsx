import React, { useState, useRef } from 'react'
import { Image, Button, App } from 'antd'
import { DeleteOutlined, PictureOutlined } from '@ant-design/icons'
import { uploadApi } from '../../api'

/**
 * 将后端返回的图片 URL（/api/files/...）解析为可访问的完整地址。
 * 与 OverhaulPlanDetail.resolvePhotoUrl 保持一致：http(s) 直链原样返回，
 * 否则拼接当前源（兼容 Vite 代理 / 同源部署）。
 */
const resolvePhotoUrl = (url) => {
  if (!url) return ''
  if (url.startsWith('http')) return url
  return window.location.origin + url
}

/**
 * 粘贴 / 点击上传单张图片组件（受控）
 *
 * props:
 *  - value:    图片 URL 字符串（受控）
 *  - onChange: (url | undefined) => void
 *  - disabled: 是否禁用（查看态）
 *  - height:   预览区高度（默认 90）
 *
 * 行为：
 *  - 监听容器 onPaste，拦截剪贴板中的图片并上传
 *  - 支持双击选择本地图片
 *  - 非图片提示「仅支持粘贴图片」；单图 >5MB 提示
 *  - 已上传后可「删除重粘」
 */
export default function PasteImageUpload({ value, onChange, disabled, height = 90 }) {
  const { message } = App.useApp()
  const [uploading, setUploading] = useState(false)
  const [dragging, setDragging] = useState(false)
  const fileInputRef = useRef(null)

  const doUpload = async (file) => {
    const isImage = file.type?.startsWith('image/')
    if (!isImage) {
      message.error('仅支持粘贴图片')
      return
    }
    const isLt5M = file.size / 1024 / 1024 < 5
    if (!isLt5M) {
      message.error('单张图片大小不能超过 5MB')
      return
    }
    setUploading(true)
    try {
      const res = await uploadApi.upload(file)
      const url = res?.data?.url || res?.url
      if (!url) throw new Error('上传返回异常')
      onChange?.(url)
      message.success('图片上传成功')
    } catch (e) {
      message.error(e?.message || '图片上传失败')
    } finally {
      setUploading(false)
    }
  }

  // 粘贴板上传：将 ClipboardEvent 中的图片上传
  const handlePaste = async (e) => {
    if (disabled) return
    const items = e.clipboardData?.items
    if (!items) return
    for (const item of items) {
      if (item.kind === 'file' && item.type?.startsWith('image/')) {
        e.preventDefault()
        const file = item.getAsFile()
        if (file) {
          await doUpload(file)
          break
        }
      }
    }
  }

  const handleSelect = (e) => {
    const file = e.target.files?.[0]
    if (file) doUpload(file)
    // 允许重复选择同一文件
    e.target.value = ''
  }

  const handleDoubleClick = () => {
    if (disabled) return
    fileInputRef.current?.click()
  }

  // ===== 拖拽上传 =====
  const handleDragOver = (e) => {
    if (disabled) return
    e.preventDefault()
    e.stopPropagation()
  }

  const handleDragEnter = (e) => {
    if (disabled) return
    e.preventDefault()
    e.stopPropagation()
    setDragging(true)
  }

  const handleDragLeave = (e) => {
    if (disabled) return
    e.preventDefault()
    e.stopPropagation()
    setDragging(false)
  }

  const handleDrop = async (e) => {
    if (disabled) return
    e.preventDefault()
    e.stopPropagation()
    setDragging(false)
    const file = e.dataTransfer?.files?.[0]
    if (file) await doUpload(file)
  }

  if (disabled && !value) {
    return <div style={{ color: '#bbb', fontSize: 12 }}>—</div>
  }

  return (
    <div
      onPaste={handlePaste}
      onDragOver={handleDragOver}
      onDragEnter={handleDragEnter}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className="paste-image-upload"
      style={{
        border: `1px dashed ${dragging ? '#1890ff' : '#d9d9d9'}`,
        borderRadius: 6,
        minHeight: height,
        padding: 8,
        textAlign: 'center',
        background: dragging ? '#e6f7ff' : '#fafafa',
        position: 'relative',
        transition: 'border-color 0.2s, background 0.2s',
      }}
    >
      {value ? (
        <div>
          <Image
            src={resolvePhotoUrl(value)}
            width={height - 16}
            height={height - 16}
            style={{ objectFit: 'cover', borderRadius: 4 }}
          />
          {!disabled && (
            <div style={{ marginTop: 4 }}>
              <Button
                size="small"
                danger
                icon={<DeleteOutlined />}
                onClick={() => onChange?.(undefined)}
              >
                删除重粘
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: height,
          color: disabled ? '#bbb' : '#999',
          fontSize: 12,
          lineHeight: 1.4,
        }}>
          {disabled ? (
            '无图片'
          ) : (
            <span onDoubleClick={handleDoubleClick} style={{ cursor: 'pointer' }}>
              <input
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={handleSelect}
                disabled={disabled}
                ref={fileInputRef}
              />
              <PictureOutlined /> 粘贴、拖拽或双击上传
            </span>
          )}
        </div>
      )}
      {uploading && (
        <div style={{ position: 'absolute', top: 4, right: 6, fontSize: 12, color: '#1890ff' }}>
          上传中…
        </div>
      )}
    </div>
  )
}
