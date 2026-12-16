import React, { useState, useRef, useEffect } from 'react'
import { Modal, Tooltip } from 'antd'
import { CloseCircleFilled, PictureOutlined } from '@ant-design/icons'
import { useFileIntake } from '../../hooks/useFileIntake'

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
 * 图片上传格子（受控，仅接受图片，固定正方形）
 *
 * 交互：
 *  - 拖拽图片到格子        → 上传
 *  - 单击聚焦格子后 Ctrl+V → 粘贴上传
 *  - 单击已上传缩略图      → 放大查看
 *  - 双击格子              → 打开图片选择器换图（accept=image/*）
 *  - 悬停已上传图片        → 右上角小叉移除
 *
 * 单击放大与双击换图冲突处理：缩略图单击延迟 220ms 放大，双击时取消定时器并
 * 让事件冒泡到容器触发选图，从而两个交互都保留。
 *
 * props:
 *  - value:    图片 URL 字符串（受控）
 *  - onChange: (url | undefined) => void
 *  - disabled: 查看态（禁用所有输入）
 *  - height:   正方形格子边长（默认 64）
 */
export default function PasteImageUpload({ value, onChange, disabled, height = 64 }) {
  const [hovered, setHovered] = useState(false)
  const [previewOpen, setPreviewOpen] = useState(false)
  const clickTimerRef = useRef(null)

  const { getRootProps, getInputProps, uploading, dragging } = useFileIntake({
    accept: 'image/*',
    acceptTypes: ['image/'],
    maxSize: 5 * 1024 * 1024,
    multiple: false,
    disabled,
    typeErrorMsg: '仅支持上传图片',
    sizeErrorMsg: '单张图片不能超过 {max}',
    successMsg: '图片上传成功',
    onUploaded: (results) => onChange?.(results[0].url),
  })

  // 组件卸载时清理待触发的放大定时器
  useEffect(() => () => {
    if (clickTimerRef.current) clearTimeout(clickTimerRef.current)
  }, [])

  // 单击缩略图：延迟放大，给双击留出判定窗口
  const handleThumbClick = () => {
    if (clickTimerRef.current) clearTimeout(clickTimerRef.current)
    clickTimerRef.current = setTimeout(() => {
      setPreviewOpen(true)
      clickTimerRef.current = null
    }, 220)
  }

  // 双击缩略图：取消放大，事件冒泡到容器触发换图
  const handleThumbDoubleClick = () => {
    if (clickTimerRef.current) {
      clearTimeout(clickTimerRef.current)
      clickTimerRef.current = null
    }
  }

  // 查看态且无图：与其他空值列统一显示占位横线
  if (disabled && !value) {
    return <div style={{ color: '#bbb', fontSize: 12, textAlign: 'center' }}>—</div>
  }

  const src = resolvePhotoUrl(value)
  const box = height

  return (
    <>
      <div
        {...getRootProps()}
        className="paste-image-upload"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        title={disabled ? '单击放大' : '单击放大，双击换图；可粘贴或拖拽上传图片'}
        style={{
          width: box,
          height: box,
          border: `1px dashed ${dragging ? '#1677ff' : '#d9d9d9'}`,
          borderRadius: 6,
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: dragging ? '#e6f7ff' : '#fafafa',
          overflow: 'hidden',
          cursor: disabled ? 'default' : 'pointer',
          transition: 'border-color 0.2s, background 0.2s',
        }}
      >
        <input {...getInputProps()} style={{ display: 'none' }} />
        {value ? (
          <img
            src={src}
            alt="图片预览"
            onClick={handleThumbClick}
            onDoubleClick={handleThumbDoubleClick}
            style={{
              width: box - 2,
              height: box - 2,
              objectFit: 'cover',
              display: 'block',
              cursor: 'zoom-in',
            }}
          />
        ) : (
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 2,
            color: disabled ? '#bbb' : '#bfbfbf',
            userSelect: 'none',
          }}>
            <PictureOutlined style={{ fontSize: 16, lineHeight: 1 }} />
            <span style={{ fontSize: 10, lineHeight: 1.2, whiteSpace: 'nowrap' }}>上传图片</span>
          </div>
        )}

        {/* 移除图片：悬停时右上角小叉，不占额外高度 */}
        {value && !disabled && hovered && (
          <Tooltip title="移除图片">
            <CloseCircleFilled
              onClick={(e) => { e.stopPropagation(); onChange?.(undefined) }}
              style={{
                position: 'absolute', top: 2, right: 2, fontSize: 16, color: '#ff4d4f',
                background: 'rgba(255,255,255,0.92)', borderRadius: '50%',
                cursor: 'pointer', lineHeight: 1,
              }}
            />
          </Tooltip>
        )}

        {/* 上传中遮罩：覆盖整个格子，不改变尺寸 */}
        {uploading && (
          <div style={{
            position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: 'rgba(255,255,255,0.78)', color: '#1677ff', fontSize: 12,
          }}>上传中…</div>
        )}
      </div>

      {/* 大图预览：仅在有图片时挂载 */}
      {value && (
        <Modal
          open={previewOpen}
          footer={null}
          onCancel={() => setPreviewOpen(false)}
          title="图片预览"
          width="min(90vw, 900px)"
          centered
        >
          <img src={src} alt="大图" style={{ width: '100%', display: 'block' }} />
        </Modal>
      )}
    </>
  )
}
