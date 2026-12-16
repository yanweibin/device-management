import React from 'react'
import { InboxOutlined } from '@ant-design/icons'
import { Spin } from 'antd'
import { useFileIntake } from '../hooks/useFileIntake'

/**
 * 通用上传区组件 —— 标准化「拖拽 / 粘贴 / 双击选择」三种上传方式
 *
 * 三种交互：
 *   - 拖拽文件到区域 → 上传
 *   - 聚焦区域后 Ctrl+V 粘贴文件/图片 → 上传
 *   - 双击区域 → 打开文件选择器（单击仅聚焦，便于粘贴）
 *
 * 校验、上传、成功/失败反馈、上传中状态由 useFileIntake 统一处理。
 * 上传后的业务处理由 onUploaded 决定（存 URL、调业务 API、压缩等）。
 *
 * props 除 useFileIntake 的选项外，另有：
 *  - icon / text / hint   区域文案（可 omit 后用 children 自定义）
 *  - children            自定义区域内容（优先于默认文案）
 *  - height              最小高度
 *  - bordered            是否显示虚线边框（默认 true）
 *  - onUploaded          见 useFileIntake
 *  - globalPaste         弹窗内使用：任意位置 Ctrl+V 均可上传（不依赖区域焦点）
 *  - style / className    容器额外样式
 */
export default function SmartUploadZone({
  accept,
  acceptTypes,
  acceptExts,
  maxSize,
  multiple,
  disabled,
  typeErrorMsg,
  sizeErrorMsg,
  uploader,
  collectOnly,
  onFiles,
  onUploaded,
  successMsg,
  globalPaste,
  icon,
  text = '点击、拖拽文件到此区域，或按 Ctrl+V 粘贴上传',
  hint,
  children,
  height = 96,
  bordered = true,
  style,
  className,
}) {
  const { getRootProps, getInputProps, uploading, dragging } = useFileIntake({
    accept,
    acceptTypes,
    acceptExts,
    maxSize,
    multiple,
    disabled,
    typeErrorMsg,
    sizeErrorMsg,
    uploader,
    collectOnly,
    onFiles,
    onUploaded,
    successMsg,
    globalPaste,
  })

  return (
    <div
      {...getRootProps()}
      className={className}
      style={{
        border: bordered ? `2px dashed ${dragging ? '#1677ff' : '#d9d9d9'}` : 'none',
        borderRadius: 8,
        padding: '16px 24px',
        minHeight: height,
        textAlign: 'center',
        background: dragging ? '#e6f7ff' : '#fafafa',
        cursor: disabled ? 'default' : uploading ? 'default' : 'pointer',
        outline: 'none',
        transition: 'border-color 0.2s, background 0.2s',
        position: 'relative',
        ...style,
      }}
    >
      <input {...getInputProps()} style={{ display: 'none' }} />
      {uploading ? (
        <div>
          <Spin />
          <div style={{ marginTop: 8, fontSize: 13, color: '#999' }}>上传中…</div>
        </div>
      ) : children ? children : (
        <div style={{ color: disabled ? '#bbb' : '#999', fontSize: 13, lineHeight: 1.6 }}>
          {icon || <InboxOutlined style={{ fontSize: 32, color: '#1677ff' }} />}
          <div style={{ marginTop: 6 }}>{text}</div>
          {hint && <div style={{ marginTop: 2, fontSize: 12, color: '#aaa' }}>{hint}</div>}
        </div>
      )}
    </div>
  )
}
