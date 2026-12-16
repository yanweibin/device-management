import { useCallback, useEffect, useRef, useState } from 'react'
import { App } from 'antd'
import { uploadApi } from '../api'

/**
 * 统一文件采集 Hook —— 标准化三种上传方式：
 *   1. 拖拽上传（onDrop）
 *   2. 剪贴板粘贴上传（onPaste，仅取 kind==='file' 的条目；纯文本/HTML 不触发）
 *   3. 双击选择上传（onDoubleClick 打开文件选择器；单击仅聚焦，便于 Ctrl+V）
 *
 * 统一处理：文件校验（类型/大小）、上传、成功/失败反馈、异常提示、上传中状态。
 *
 * 三种业务模式：
 *   - 默认：内部调用 uploadApi.upload，完成后回调 onUploaded(results)
 *   - 自定义 uploader：如图片压缩为 base64（不落服务器），签名 async(file)=>({url,fileName,fileSize})
 *   - collectOnly：只采集+校验，回调 onFiles(files)，由入口自行决定何时上传（待上传队列 / Excel 导入）
 *
 * @param {Object} options
 * @param {string} options.accept              input 的 accept 属性
 * @param {string[]|string} options.acceptTypes 允许的 MIME 前缀，如 ['image/']；不配置=该维度不参与校验
 * @param {string[]} options.acceptExts        允许的扩展名兜底，如 ['.pdf']；与 MIME 任一命中即通过
 * @param {number} options.maxSize             单文件上限（字节），默认 50MB
 * @param {boolean} options.multiple           是否多文件，默认 true
 * @param {boolean} options.disabled           禁用态
 * @param {string} options.typeErrorMsg        类型不符提示
 * @param {string} options.sizeErrorMsg        超限提示（{max} 占位替换为 MB 数）
 * @param {Function} options.uploader          自定义上传 async(file)=>({url,fileName,fileSize})
 * @param {boolean} options.collectOnly        为 true 时只采集不上传
 * @param {Function} options.onFiles           collectOnly 回调 (files: File[])
 * @param {Function} options.onUploaded        上传完成回调 (results: Array<{url,fileName,fileSize,file}>)
 * @param {string} options.successMsg          成功提示模板，{n} 替换为成功个数；空字符串=不提示
 * @param {boolean} options.globalPaste        为 true 时在 document 级监听粘贴（弹窗打开期间任意位置 Ctrl+V 均可上传，
 *        不依赖焦点是否落在上传区）。用于 AntD Dragger 等内部焦点难控制的场景。默认 false
 */
export function useFileIntake({
  accept,
  acceptTypes = [],
  acceptExts = [],
  maxSize = 50 * 1024 * 1024,
  multiple = true,
  disabled = false,
  typeErrorMsg = '文件类型不支持',
  sizeErrorMsg = '单个文件不能超过 {max}',
  uploader = null,
  collectOnly = false,
  onFiles = null,
  onUploaded = null,
  successMsg = '上传成功',
  globalPaste = false,
} = {}) {
  const { message } = App.useApp()
  const inputRef = useRef(null)
  const [uploading, setUploading] = useState(false)
  const [dragging, setDragging] = useState(false)
  const busyRef = useRef(false)

  const typeList = Array.isArray(acceptTypes) ? acceptTypes : (acceptTypes ? [acceptTypes] : [])
  const extList = Array.isArray(acceptExts) ? acceptExts : (acceptExts ? [acceptExts] : [])
  const typeKey = typeList.join(',')
  const extKey = extList.join(',')

  const getExt = useCallback((name) => {
    if (!name || !name.includes('.')) return ''
    return name.slice(name.lastIndexOf('.')).toLowerCase()
  }, [])

  // 校验：MIME 或扩展名任一命中即通过；两个维度都没配置则不校验类型
  // 注意：未配置的维度视为「不命中」而非「全部通过」，否则只配 acceptExts 时会放行任意文件
  const validateFiles = useCallback((fileList) => {
    const valid = []
    const errors = []
    const checkType = typeList.length > 0 || extList.length > 0
    for (const file of fileList) {
      const mimeOk = typeList.length > 0 && !!file.type && typeList.some(t => file.type.startsWith(t))
      const extOk = extList.length > 0 && extList.includes(getExt(file.name))
      if (checkType && !mimeOk && !extOk) {
        errors.push(`${file.name}：${typeErrorMsg}`)
        continue
      }
      if (file.size > maxSize) {
        errors.push(`${file.name}：${sizeErrorMsg.replace('{max}', (maxSize / 1024 / 1024).toFixed(0) + 'MB')}`)
        continue
      }
      valid.push(file)
    }
    return { valid, errors }
  }, [typeKey, extKey, maxSize, typeErrorMsg, sizeErrorMsg, getExt])

  // 核心流程：校验 → （可选）上传 → 汇总反馈 → 业务回调
  const intake = useCallback(async (fileList) => {
    if (disabled || busyRef.current) return
    let files = Array.from(fileList || [])
    if (!files.length) return
    if (!multiple) files = files.slice(0, 1)

    const { valid, errors } = validateFiles(files)
    errors.forEach(err => message.error(err))
    if (!valid.length) return

    // 仅采集模式：交给入口自己处理
    if (collectOnly) {
      if (onFiles) await onFiles(valid)
      return
    }

    busyRef.current = true
    setUploading(true)
    const results = []
    try {
      for (const file of valid) {
        try {
          let data
          if (uploader) {
            data = await uploader(file)
          } else {
            const res = await uploadApi.upload(file)
            const raw = res?.data || {}
            data = { url: raw.url || res?.url, fileName: raw.fileName || file.name, fileSize: raw.fileSize || file.size }
          }
          if (!data?.url) throw new Error('上传未返回文件地址')
          results.push({ url: data.url, fileName: data.fileName || file.name, fileSize: data.fileSize || file.size, file })
        } catch (err) {
          message.error(`${file.name} 上传失败：${err?.message || '未知错误'}`)
        }
      }
      if (results.length > 0) {
        if (successMsg) message.success(successMsg.replace('{n}', results.length))
        if (onUploaded) await onUploaded(results)
      }
    } finally {
      busyRef.current = false
      setUploading(false)
    }
  }, [disabled, multiple, collectOnly, onFiles, uploader, validateFiles, onUploaded, successMsg, message])

  const openPicker = useCallback(() => {
    if (disabled) return
    inputRef.current?.click()
  }, [disabled])

  // 全局粘贴：弹窗打开期间，任意位置 Ctrl+V 都能上传，不依赖焦点是否落在上传区
  // 用 ref 保存最新 intake，避免其变化时反复解绑/绑定监听
  const intakeRef = useRef(intake)
  useEffect(() => { intakeRef.current = intake })
  useEffect(() => {
    if (!globalPaste || disabled) return undefined
    const onPaste = (e) => {
      const items = e.clipboardData?.items
      if (!items || !items.length) return
      const files = []
      for (const item of items) {
        if (item.kind === 'file') {
          const file = item.getAsFile()
          if (file) files.push(file)
        }
      }
      if (!files.length) return
      e.preventDefault()
      e.stopPropagation()
      intakeRef.current(files)
    }
    document.addEventListener('paste', onPaste)
    return () => document.removeEventListener('paste', onPaste)
  }, [globalPaste, disabled])

  // 容器 props：双击打开文件选择器、拖拽、粘贴
  // globalPaste 模式下不挂 onPaste，避免与 document 监听重复触发
  const getRootProps = useCallback(() => ({
    tabIndex: disabled ? undefined : 0,
    onDoubleClick: openPicker,
    onDragOver: (e) => {
      if (disabled) return
      e.preventDefault()
      e.stopPropagation()
    },
    onDragEnter: (e) => {
      if (disabled) return
      e.preventDefault()
      e.stopPropagation()
      setDragging(true)
    },
    onDragLeave: (e) => {
      if (disabled) return
      e.preventDefault()
      e.stopPropagation()
      setDragging(false)
    },
    onDrop: (e) => {
      if (disabled) return
      e.preventDefault()
      e.stopPropagation()
      setDragging(false)
      intake(e.dataTransfer?.files)
    },
    // globalPaste 用 document 监听，容器不再重复挂 onPaste
    ...(globalPaste ? {} : {
      onPaste: (e) => {
        if (disabled) return
        const items = e.clipboardData?.items
        if (!items || !items.length) return
        const files = []
        for (const item of items) {
          if (item.kind === 'file') {
            const file = item.getAsFile()
            if (file) files.push(file)
          }
        }
        if (!files.length) return
        e.preventDefault()
        intake(files)
      },
    }),
  }), [disabled, openPicker, intake, globalPaste])

  const getInputProps = useCallback(() => ({
    ref: inputRef,
    type: 'file',
    accept,
    multiple,
    disabled,
    onChange: (e) => {
      intake(e.target.files)
      e.target.value = ''
    },
  }), [accept, multiple, disabled, intake])

  return {
    getRootProps,
    getInputProps,
    openPicker,
    uploading,
    dragging,
    intake,
    validateFiles,
  }
}
