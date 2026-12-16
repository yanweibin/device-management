import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Table, Button, Input, DatePicker, Space, Modal, Drawer,
  message, Tag, Tooltip, Popconfirm, Divider, Alert, Segmented, Image
} from 'antd'
import {
  SaveOutlined, DownloadOutlined, SettingOutlined, PlusOutlined, DeleteOutlined,
  ClearOutlined, PrinterOutlined, ArrowDownOutlined, WarningOutlined, UndoOutlined
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { kilnShellApi } from '../../api/kilnShell'
import { uploadApi } from '../../api'
import { useFileIntake } from '../../hooks/useFileIntake'
import {
  PAGE_TITLE, DRAFT_KEY_NEW, POINT_KEYS, POINT_LABELS,
  MAX_MEASURE, OVER_THICK_RATIO, WEAR_WARN, WEAR_WARN_LABEL, expectedText,
  DEFAULT_NOTES, DEFAULT_SECTIONS,
  newGroup, buildSections, nextSectionId, isBlank, normalizeMeasure, evalGroup, isGroupAbnormal, statsOf,
  sameSectionDefs, sameSectionCount, sameDefs, defsToDraft,
  loadGlobalSectionSettings, saveSectionDefs, clearSavedSectionDefs,
  saveNotes, clearSavedNotes,
  sectionsToRequest, requestToSections, downloadExcel, printHtml
} from './kilnShellShared'
import KilnShellSectionEditor from './KilnShellSectionEditor'
import { useAuth } from '../../contexts/AuthContext'

// ============================================================
// 窑筒体厚度测量 — 录入 / 查看 Modal
// mode: 'create' 新增 | 'edit' 编辑 | 'view' 只读查看
// ============================================================

// 读取「新增」草稿（未保存的录入内容）。定义有变化时按节段位置迁移已录实测值。
// 基准 = 「全局设置」（节段定义 + 底部说明文字）：原厚度等属于本台窑的固有参数，先看全局设置再看代码默认值，
// 这样即使草稿已随「保存到台账」被清空，改过的原厚度也不会被重置。
const loadCreateDraft = () => {
  try {
    const g = loadGlobalSectionSettings()
    const baseDefs = g.defs
    const fallbackNotes = g.notes

    const raw = localStorage.getItem(DRAFT_KEY_NEW)
    if (!raw) return null
    const p = JSON.parse(raw)
    if (!p || !Array.isArray(p.sections) || p.sections.length === 0) return null

    const normalize = (list) => list.map((s, i) => {
      const span = Math.max(1, Number(s.span) || 1)
      const groups = []
      for (let g = 0; g < span; g++) groups.push({ ...newGroup(), ...(s.groups?.[g] || {}) })
      return { ...s, id: s.id || nextSectionId(), span, groups }
    })

    // 图片 URL 已在服务端，草稿只存引用，保证关掉弹窗再打开不丢
    const photos = Array.isArray(p.photos) ? p.photos.filter(Boolean) : []

    // 必须把 defsCustomized 一并带出：否则组件 state 永远为 false，
    // 自动暂存会把它写回 false，导致「用户自定义的节段定义」在第二次打开弹窗时被重置为默认值。
    const defsCustomized = p.defsCustomized === true

    const defsChanged = !defsCustomized && !sameDefs(p.sections, baseDefs)
    if (!defsChanged) {
      return { sections: normalize(p.sections), header: p.header, notes: p.notes || fallbackNotes, photos, defsCustomized, defsChanged: false }
    }
    // 定义已变 → 用当前基准定义，布局一致时按位置迁移已录值
    const base = buildSections(baseDefs)
    if (!sameSectionCount(p.sections, baseDefs)) {
      return { sections: base, header: p.header, notes: p.notes || fallbackNotes, photos, defsCustomized, defsChanged: true, migrated: false }
    }
    const migrated = base.map((s, i) => {
      const oldGroups = p.sections[i]?.groups || []
      const groups = []
      for (let g = 0; g < s.span; g++) groups.push({ ...newGroup(), ...(oldGroups[g] || {}) })
      return { ...s, groups }
    })
    return { sections: migrated, header: p.header, notes: p.notes || fallbackNotes, photos, defsCustomized, defsChanged: true, migrated: true }
  } catch {
    return null
  }
}

export default function KilnShellMeasureModal({ open, mode = 'create', recordId, onClose, onSaved }) {
  const { hasPermission } = useAuth()
  const canExport = hasPermission('inspection:export')
  const canEdit = hasPermission(mode === 'edit' ? 'inspection:update' : 'inspection:create')
  const canConfig = hasPermission('inspection:config')
  const readOnly = mode === 'view'
  const [messageApi, contextHolder] = message.useMessage()

  const [sections, setSections] = useState(() => buildSections(loadGlobalSectionSettings().defs))
  const [header, setHeader] = useState(() => ({ drafter: '', measureDate: dayjs() }))
  const [notes, setNotes] = useState(DEFAULT_NOTES)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [draftHint, setDraftHint] = useState('')

  // 「新增」草稿是否已被用户在「节段设置」中显式改过定义
  const [defsCustomized, setDefsCustomized] = useState(false)

  // 节段显示顺序：null = 按模式自动（录入=倒序、查看=正序），'asc'/'desc' = 用户手动覆盖。
  // 只影响表格显示顺序与上下行键盘导航；sections 本身永远是正序（保存、导出、打印都用它）。
  const [orderOverride, setOrderOverride] = useState(null)
  const reversed = orderOverride ? orderOverride === 'desc' : !readOnly

  // 现场检测图片（整条记录一份）：存 /api/files/... 的 URL 列表
  const [photos, setPhotos] = useState([])
  const [photoDragging, setPhotoDragging] = useState(false)
  // 用「进行中计数」而不是布尔：一次拖入多张时，先完成的那张不会把「上传中」提示提前关掉
  const [photoUploadingCount, setPhotoUploadingCount] = useState(0)
  const photoUploading = photoUploadingCount > 0
  // 自建隐藏文件选择器（不用 antd Upload：它自带拖拽能力，拖到它身上会和整块拖拽区重复触发）
  const photoInputRef = useRef(null)

  // 正在填写哪一节（sectionId）：该节的所有行一起高亮，让「整节」一眼可辨。
  // 只在焦点进入测量表格时设置，焦点离开整个表格区域时才清除（同节内换格不会闪）。
  const [activeSectionId, setActiveSectionId] = useState(null)

  // 节段设置抽屉
  const [setOpen, setSetOpen] = useState(false)
  const [draftSections, setDraftSections] = useState([])
  const [draftNotes, setDraftNotes] = useState('')

  // 整列批量填充
  const [bulkColumn, setBulkColumn] = useState(null)
  const [bulkValue, setBulkValue] = useState('')

  const cellRefs = useRef({})

  // ===== 打开时初始化 =====
  useEffect(() => {
    if (!open) return
    setDraftHint('')
    // 每次打开都回到「按模式自动」的顺序（录入=倒序、查看=正序）
    setOrderOverride(null)
    setPhotoDragging(false)
    setActiveSectionId(null)
    if (mode === 'create') {
      const d = loadCreateDraft()
      if (d) {
        setSections(d.sections)
        setHeader({
          drafter: d.header?.drafter ?? (sessionStorage.getItem('currentUser') || ''),
          measureDate: d.header?.measureDate ? dayjs(d.header.measureDate) : dayjs()
        })
        setNotes(d.notes || DEFAULT_NOTES)
        setPhotos(d.photos || [])
        setDefsCustomized(d.defsCustomized === true)
        setDraftHint(d.defsChanged
          ? (d.migrated
            ? '表格已按当前节段定义（原厚度/期望厚度/行数）刷新，并恢复了上次未保存的录入内容（已录实测值按节段位置保留）'
            : '表格已按当前节段定义（原厚度/期望厚度/行数）刷新，并恢复了制表人与说明文字（旧节段结构已重置）')
          : '已恢复上次未保存的录入内容')
      } else {
        // 无草稿：整套套用「全局设置」（节段定义 + 底部说明文字）
        const g = loadGlobalSectionSettings()
        setSections(buildSections(g.defs))
        setHeader({ drafter: sessionStorage.getItem('currentUser') || '', measureDate: dayjs() })
        setNotes(g.notes)
        setPhotos([])
        setDefsCustomized(false)
      }
      return
    }
    // edit / view：以后端记录为准
    let alive = true
    setLoading(true)
    kilnShellApi.detail(recordId)
      .then(res => {
        if (!alive) return
        const d = res.data || {}
        setSections(requestToSections(d.sections))
        setHeader({
          drafter: d.drafter || '',
          measureDate: d.measureDate ? dayjs(d.measureDate) : null
        })
        setNotes(d.notes || DEFAULT_NOTES)
        setPhotos(Array.isArray(d.photos) ? d.photos.filter(Boolean) : [])
      })
      .catch(e => messageApi.error(e?.message || '加载测量记录失败'))
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode, recordId])

  // ===== 「新增」草稿自动暂存（防抖 800ms）=====
  // timer 存到 ref：保存到台账成功时要能立刻取消这次待写入。否则「改完不到 800ms 就点保存」，
  // 待写入会在删掉草稿之后又把草稿写回去，下次新增会带出上一次的实测值。
  const draftTimerRef = useRef(null)
  useEffect(() => {
    if (!open || mode !== 'create' || readOnly) return undefined
    draftTimerRef.current = setTimeout(() => {
      draftTimerRef.current = null
      try {
        localStorage.setItem(DRAFT_KEY_NEW, JSON.stringify({
          sections,
          defsCustomized,
          header: {
            drafter: header.drafter,
            measureDate: header.measureDate ? header.measureDate.format('YYYY-MM-DD') : null
          },
          notes,
          photos,
          savedAt: Date.now()
        }))
      } catch { /* localStorage 不可用时静默 */ }
    }, 800)
    return () => { clearTimeout(draftTimerRef.current); draftTimerRef.current = null }
  }, [open, mode, readOnly, sections, header, notes, photos, defsCustomized])

  // ===== 行展开：一节段 = span 行，首行承担合并单元格 =====
  // 行数组按「显示顺序」生成：reversed 时从最后一节往回排（窑头 → 窑尾）。
  // 注意 sectionIndex 始终是「真实序号 - 1」，所以倒序显示时最上面的行序号仍是 33，
  // 不会把 第33节 标成 1。键盘上下行导航直接走这个数组，因此自动跟随显示顺序。
  const rows = useMemo(() => {
    const ordered = sections.map((s, trueIndex) => ({ s, trueIndex }))
    if (reversed) ordered.reverse()
    const out = []
    ordered.forEach(({ s, trueIndex }) => {
      const span = Math.max(1, s.span || 1)
      for (let gi = 0; gi < span; gi++) {
        out.push({
          key: `${s.id}#${gi}`,
          sectionId: s.id,
          sectionIndex: trueIndex,
          section: s,
          groupIndex: gi,
          group: s.groups?.[gi] || newGroup(),
          isFirst: gi === 0,
          span
        })
      }
    })
    return out
  }, [sections, reversed])

  const stats = useMemo(() => statsOf(sections), [sections])

  const seqOf = (sectionIndex) => sectionIndex + 1

  const updateCell = useCallback((sectionId, groupIndex, key, value) => {
    setSections(ss => ss.map(s => {
      if (s.id !== sectionId) return s
      const groups = (s.groups || []).map((g, gi) => (gi === groupIndex ? { ...g, [key]: value } : g))
      return { ...s, groups }
    }))
  }, [])

  // ===== 键盘导航：Tab 横向、回车下行同列 =====
  const focusCell = (rowKey, pointKey) => {
    const ref = cellRefs.current[`${rowKey}|${pointKey}`]
    if (ref && ref.focus) ref.focus()
  }
  const handleTab = (rowKey, pointKey, e) => {
    e.preventDefault()
    const pi = POINT_KEYS.indexOf(pointKey)
    const nextPi = e.shiftKey ? pi - 1 : pi + 1
    if (nextPi >= 0 && nextPi < POINT_KEYS.length) {
      focusCell(rowKey, POINT_KEYS[nextPi])
      return
    }
    // 行末/行首 → 移到相邻行的首/末列
    const idx = rows.findIndex(r => r.key === rowKey)
    const target = rows[idx + (e.shiftKey ? -1 : 1)]
    if (target) focusCell(target.key, POINT_KEYS[e.shiftKey ? POINT_KEYS.length - 1 : 0])
  }
  const handleEnter = (rowKey, pointKey, e) => {
    e.preventDefault()
    const idx = rows.findIndex(r => r.key === rowKey)
    const target = rows[idx + 1]
    if (target) focusCell(target.key, pointKey)
  }

  // ===== 整列批量填充 =====
  const openBulk = (pointKey) => {
    setBulkColumn(pointKey)
    setBulkValue('')
  }
  const applyBulk = () => {
    const v = normalizeMeasure(bulkValue)
    if (isBlank(v)) {
      messageApi.warning('请输入填充值')
      return
    }
    setSections(ss => ss.map(s => ({
      ...s,
      groups: (s.groups || []).map(g => (isBlank(g[bulkColumn]) ? { ...g, [bulkColumn]: v } : g))
    })))
    messageApi.success(`已填入 ${POINT_LABELS[POINT_KEYS.indexOf(bulkColumn)]} 的空白单元格`)
    setBulkColumn(null)
    setBulkValue('')
  }

  const clearAll = () => {
    setSections(ss => ss.map(s => ({ ...s, groups: (s.groups || []).map(() => newGroup()) })))
    messageApi.success('已清空全部实测值')
  }

  // ===== 节段设置（全局）=====
  // 抽屉里编辑的始终是「全局设置」那一份 —— 节段定义（原厚度/期望厚度/行数/名称）与底部说明文字
  // 都是本台窑的固有参数，不是某条记录的局部配置。打开时以全局设置为初值；
  // 保存后既写全局（以后每次新增都沿用），也应用到当前这条正在录入/编辑的记录。
  // 「配置与看板 → 窑筒体节段」打开的是同一个组件、同一份存储。
  const openSettings = () => {
    const g = loadGlobalSectionSettings()
    setDraftSections(defsToDraft(g.defs, sections))
    setDraftNotes(g.notes)
    setSetOpen(true)
  }
  const saveSettings = () => {
    if (draftSections.length === 0) {
      messageApi.warning('至少保留一个节段')
      return
    }
    const defsCustom = !sameSectionDefs(draftSections)
    const notesCustom = (draftNotes || '') !== DEFAULT_NOTES
    setSections(prev => draftSections.map((d, i) => {
      const old = prev.find(p => p.id === d.id)
      const span = Math.max(1, Number(d.span) || 1)
      const groups = []
      for (let g = 0; g < span; g++) groups.push(old?.groups?.[g] || newGroup())
      return {
        id: d.id,
        name: (d.name || '').trim() || `第${i + 1}节`,
        span,
        originalThickness: d.originalThickness,
        groups
      }
    }))
    setNotes(draftNotes)
    setDefsCustomized(defsCustom)
    // 落盘为「全局设置」：独立于录入草稿，保存到台账后也不丢，以后每次新增都沿用；
    // 改回出厂默认值时清除，下次新增回到 DEFAULT_SECTIONS / DEFAULT_NOTES。
    if (defsCustom) saveSectionDefs(draftSections)
    else clearSavedSectionDefs()
    if (notesCustom) saveNotes(draftNotes)
    else clearSavedNotes()
    setSetOpen(false)
    messageApi.success(defsCustom || notesCustom
      ? '已保存为全局设置，以后每次新增录入都会沿用'
      : '已保存：当前与出厂默认值一致，以后每次新增都用出厂默认值')
  }
  const resetSettings = () => {
    setDraftSections(defsToDraft(DEFAULT_SECTIONS, sections))
    setDraftNotes(DEFAULT_NOTES)
    messageApi.info('已填入出厂默认值，点「保存」后生效')
  }

  // ===== 现场检测图片（整条记录一份）：点击 / 拖拽 / Ctrl+V 粘贴 =====
  // 兜底去重：同一份文件在极短时间内被重复投递时只处理一次。
  // （正常情况下一次用户操作只会走到这里一次；这是防止某个入口被重复派发事件而传成两张。
  //   只用「极短时间窗」判定，所以隔几秒再传同一张图不受影响。）
  const recentDropsRef = useRef(new Map())
  const DEDUP_WINDOW_MS = 1200
  const isDuplicateDrop = (file) => {
    const fp = [file.name, file.size, file.lastModified, file.type].join('|')
    const now = Date.now()
    const seen = recentDropsRef.current
    for (const [k, t] of seen) if (now - t > DEDUP_WINDOW_MS) seen.delete(k)
    if (seen.has(fp)) return true
    seen.set(fp, now)
    return false
  }

  // 统一校验规则（与系统其他上传入口共用 useFileIntake）
  const { validateFiles } = useFileIntake({
    acceptTypes: ['image/'],
    maxSize: 20 * 1024 * 1024,
    typeErrorMsg: '仅支持上传图片',
    sizeErrorMsg: '超过 20MB，请压缩后再上传',
  })

  const doPhotoUpload = async (file) => {
    if (!file) return
    if (isDuplicateDrop(file)) return
    const { errors } = validateFiles([file])
    if (errors.length) { errors.forEach(e => messageApi.error(e)); return }
    setPhotoUploadingCount(c => c + 1)
    try {
      const res = await uploadApi.upload(file)
      const url = res?.data?.url
      if (url) {
        setPhotos(ps => [...ps, url])
        messageApi.success('图片上传成功')
      } else {
        messageApi.error('上传失败：未返回文件地址')
      }
    } catch (e) {
      messageApi.error(e?.message || '图片上传失败')
    } finally {
      setPhotoUploadingCount(c => c - 1)
    }
  }

  // 点击上传：走自建的隐藏 input（没有再经过 antd Upload，所以不会有它的拖拽副作用）
  const handlePhotoInputChange = (e) => {
    const files = e.target?.files
    if (files && files.length) Array.from(files).forEach(f => doPhotoUpload(f))
    // 清空 value，否则连续选同一个文件不会再触发 change
    if (e.target) e.target.value = ''
  }
  const openPhotoPicker = () => photoInputRef.current?.click()

  // 粘贴上传：弹窗打开期间监听 document 级 paste，弹窗内任意位置 Ctrl+V 都能粘图
  const doPhotoUploadRef = useRef(doPhotoUpload)
  useEffect(() => { doPhotoUploadRef.current = doPhotoUpload })
  useEffect(() => {
    if (!open || readOnly) return undefined
    const onPaste = (e) => {
      const items = e.clipboardData?.items
      if (!items) return
      for (const item of items) {
        if (item.kind === 'file' && item.type?.startsWith('image/')) {
          e.preventDefault()
          const file = item.getAsFile()
          if (file) doPhotoUploadRef.current(file)
          break
        }
      }
    }
    document.addEventListener('paste', onPaste)
    return () => document.removeEventListener('paste', onPaste)
  }, [open, readOnly])

  // 拖拽兜底：把图片拖到「不是图片区」的任意位置（弹窗正文、遮罩、页面其它地方）时，
  // 阻止浏览器默认的「打开 / 下载该文件」——否则整页会被顶掉，正在填写的表单就丢了。
  // 图片区自己有 onDrop，且它在冒泡更靠前的层级，所以不受这里影响。
  useEffect(() => {
    if (!open) return undefined
    const block = (e) => {
      const types = e.dataTransfer?.types
      if (!types || !Array.from(types).includes('Files')) return
      e.preventDefault()
    }
    document.addEventListener('dragover', block)
    document.addEventListener('drop', block)
    return () => {
      document.removeEventListener('dragover', block)
      document.removeEventListener('drop', block)
    }
  }, [open])

  // 拖拽上传（支持一次拖入多张）
  const handlePhotoDragOver = (e) => {
    if (readOnly) return
    e.preventDefault()
    e.stopPropagation()
    setPhotoDragging(true)
  }
  const handlePhotoDragLeave = (e) => {
    if (readOnly) return
    e.preventDefault()
    e.stopPropagation()
    setPhotoDragging(false)
  }
  const handlePhotoDrop = (e) => {
    if (readOnly) return
    e.preventDefault()
    e.stopPropagation()
    setPhotoDragging(false)
    const files = e.dataTransfer?.files
    if (!files || !files.length) return
    const list = Array.from(files)
    const images = list.filter(f => f.type?.startsWith('image/'))
    // 一次拖入多个非图片时只提示一次，不要每张弹一个 toast
    if (!images.length) {
      messageApi.error('仅支持上传图片')
      return
    }
    if (images.length < list.length) {
      messageApi.warning(`已忽略 ${list.length - images.length} 个非图片文件`)
    }
    images.forEach(f => doPhotoUpload(f))
  }

  const removePhoto = (url) => setPhotos(ps => ps.filter(p => p !== url))

  // ===== 导出 / 打印 =====
  // 固定用 sections（正序：第1节窑尾 → 第33节窑头），不跟随表格的显示顺序，
  // 这样即使正在倒序录入，导出的报表/打印件仍是标准顺序。
  const headerForExport = useMemo(() => ({
    drafter: header.drafter,
    measureDate: header.measureDate ? header.measureDate.format('YYYY-MM-DD') : ''
  }), [header])

  const handleExport = () => {
    try {
      downloadExcel({ sections, header: headerForExport, notes })
      messageApi.success('已导出 Excel')
    } catch {
      messageApi.error('导出失败')
    }
  }
  const handlePrint = () => {
    if (!printHtml({ sections, header: headerForExport, notes })) {
      messageApi.error('浏览器拦截了弹出窗口，请允许后重试')
    }
  }

  // ===== 保存 =====
  const handleSave = async () => {
    if (sections.length === 0) {
      messageApi.warning('至少保留一个节段')
      return
    }
    setSaving(true)
    try {
      const payload = {
        measureDate: header.measureDate ? header.measureDate.format('YYYY-MM-DD') : null,
        drafter: header.drafter || null,
        notes,
        remark: null,
        photos,
        sections: sectionsToRequest(sections)
      }
      if (mode === 'edit') {
        await kilnShellApi.update(recordId, payload)
        messageApi.success('已保存修改')
      } else {
        await kilnShellApi.create(payload)
        // 先取消待写入的自动暂存，再清草稿，否则「改完不到 800ms 就保存」会把草稿又写回去。
        // 只清录入草稿 —— 节段定义存在独立 key（SECTION_DEFS_KEY），下次新增必须继续沿用。
        clearTimeout(draftTimerRef.current)
        draftTimerRef.current = null
        try { localStorage.removeItem(DRAFT_KEY_NEW) } catch { /* ignore */ }
        messageApi.success('测量记录已保存到台账')
      }
      if (onSaved) onSaved()
    } catch (e) {
      messageApi.error(e?.message || '保存失败')
    } finally {
      setSaving(false)
    }
  }

  // ===== 表格列 =====
  const mergedCell = (row) => ({ rowSpan: row.isFirst ? row.span : 0 })

  const columns = [
    {
      title: '序号', width: 64, align: 'center', onCell: mergedCell,
      render: (_, r) => (r.isFirst ? seqOf(r.sectionIndex) : null)
    },
    {
      title: '筒体', width: 140, align: 'center', onCell: mergedCell, className: 'kiln-seg',
      render: (_, r) => (r.isFirst ? r.section.name : null)
    },
    {
      title: '原厚度mm', width: 96, align: 'center', onCell: mergedCell, className: 'kiln-base',
      render: (_, r) => (r.isFirst ? (r.section.originalThickness ?? '—') : null)
    },
    ...POINT_KEYS.map((pk, pi) => ({
      title: (
        <span className="kiln-th">
          {POINT_LABELS[pi]}
          {!readOnly && (
            <Tooltip title={`给「${POINT_LABELS[pi]}」整列的空白单元格填入同一值`}>
              <Button
                type="text" size="small" icon={<ArrowDownOutlined />}
                className="kiln-bulk-btn"
                onClick={() => openBulk(pk)}
              />
            </Tooltip>
          )}
        </span>
      ),
      width: 104, align: 'center',
      render: (_, r) => {
        const original = Number(r.section.originalThickness)
        const raw = r.group?.[pk]
        const over = Number.isFinite(original) && original > 0
          && Number.isFinite(Number(raw)) && !isBlank(raw)
          && Number(raw) > original * OVER_THICK_RATIO
        // 该组被「正式判定为异常」（磨损量超原厚 1/3，或为负的异常增厚）→ 这一组的四个测点数值一并标红，
        // 与磨损量列的红字同源同口径（isGroupAbnormal 内部就要求四点填全，半填组仍是蓝色参考值）。
        // 「实测值超原厚 1.5 倍」的黄框是另一个独立信号，可能同时成立，所以类名做合并、不二选一。
        const abnormal = isGroupAbnormal(r.section, r.group)
        const cls = [over ? 'kiln-input-warn' : '', abnormal ? 'kiln-measure-danger' : ''].filter(Boolean).join(' ')
        if (readOnly) {
          return <span className={cls}>{isBlank(raw) ? '—' : raw}</span>
        }
        return (
          <Input
            size="small" variant="borderless" type="number" style={{ textAlign: 'center' }}
            className={cls}
            placeholder="—"
            value={raw ?? ''}
            ref={ref => { cellRefs.current[`${r.key}|${pk}`] = ref }}
            onChange={e => updateCell(r.sectionId, r.groupIndex, pk, e.target.value)}
            onBlur={e => {
              const next = normalizeMeasure(e.target.value)
              if (next !== e.target.value) updateCell(r.sectionId, r.groupIndex, pk, next)
            }}
            onKeyDown={e => {
              if (e.key === 'Tab') handleTab(r.key, pk, e)
              else if (e.key === 'Enter') handleEnter(r.key, pk, e)
            }}
          />
        )
      }
    })),
    {
      // 自动计算：原厚度 × 2/3（原厚度只在本节首行显示，所以期望厚度也只占首行）
      title: (
        <Tooltip title="自动计算：期望厚度 = 原厚度 × 2/3">
          <span>期望厚度mm</span>
        </Tooltip>
      ),
      width: 100, align: 'center', onCell: mergedCell, className: 'kiln-exp',
      render: (_, r) => (r.isFirst ? expectedText(r.section.originalThickness) : null)
    },
    {
      title: '磨损量%', width: 96, align: 'center', className: 'kiln-wear',
      render: (_, r) => {
        const { wear, used } = evalGroup(r.section, r.group)
        if (wear === null) return <span className="kiln-empty">—</span>
        // 判定只看磨损量本身（2026-09-25 口径调整）：超原厚 1/3 或为负 → 标红，**不再要求四点填全**。
        // 蓝色只表示「该组还没填全」（数据完整度提示），不再是"这数不算数"。
        const abnormal = wear < 0 || wear > WEAR_WARN
        const complete = used === POINT_KEYS.length
        const tip = abnormal
          ? (wear < 0
            ? `实测平均值大于原厚度：异常增厚或录入有误（按已填 ${used}/${POINT_KEYS.length} 个测点算出）`
            : `磨损量已超过原厚度的 ${WEAR_WARN_LABEL} 预警阈值（按已填 ${used}/${POINT_KEYS.length} 个测点算出）`)
          : (complete
            ? `磨损量 ${wear.toFixed(1)}%`
            : `按已填 ${used}/${POINT_KEYS.length} 个测点算出：${wear.toFixed(1)}%（该组尚未填全）`)
        return (
          <Tooltip title={tip}>
            <span className={abnormal ? 'kiln-wear-danger' : (complete ? 'kiln-wear-normal' : 'kiln-wear-partial')}>
              {abnormal && <WarningOutlined style={{ marginRight: 4 }} />}
              {wear.toFixed(1)}%
            </span>
          </Tooltip>
        )
      }
    }
  ]

  const title = readOnly ? '查看窑筒体厚度测量' : (mode === 'edit' ? '编辑窑筒体厚度测量' : '新增窑筒体厚度测量')

  return (
    <>
      <style>{`
        .kiln-page .ant-table { font-size: 13px; }
        .kiln-page .ant-table-thead > tr > th {
          background: #f7f8fa !important;
          font-weight: 600; color: #4a4a4a;
          text-align: center !important;
          padding: 6px 4px !important;
          white-space: nowrap;
        }
        /*
          相邻节用不同底色区分：第1/3/5…节（kiln-row-a）白底，第2/4/6…节（kiln-row-b）淡蓝底。
          底色挂在 <tr> 上的 CSS 变量里，td 与各标签列统一引用，这样「同一节的多行」永远同色、
          且相邻节一定能看出分界（不用再去数序号）。
          标签列（筒体/原厚度/期望厚度/磨损量）用同色系加深一档，保留「标签块」的层次感。
        */
        .kiln-page .ant-table-tbody > tr.kiln-row-a { --k-cell: #ffffff; --k-label: #eef1f5; --k-sub: #f7f8fa; --k-wear: #fbfcfe; }
        .kiln-page .ant-table-tbody > tr.kiln-row-b { --k-cell: #eef5fd; --k-label: #d8e6f7; --k-sub: #e3edf9; --k-wear: #e8f0f9; }
        .kiln-page .ant-table-tbody > tr > td {
          padding: 4px 6px !important; text-align: center;
          background: var(--k-cell, #fff);
        }
        .kiln-page .ant-table-tbody > tr:hover > td { background: #dceeff !important; }
        .kiln-page .ant-input { border: none !important; box-shadow: none !important; background: transparent !important; padding: 0 !important; text-align: right; }
        .kiln-page .kiln-seg { background: var(--k-label, #f0f2f5) !important; font-weight: 600; color: #4a4a4a; }
        .kiln-page .kiln-base { background: var(--k-sub, #f7f8fa) !important; color: #595959; font-variant-numeric: tabular-nums; }
        .kiln-page .kiln-exp { background: var(--k-sub, #f7f8fa) !important; color: #595959; font-variant-numeric: tabular-nums; }
        .kiln-page .kiln-wear { background: var(--k-wear, #fbfcfe) !important; font-variant-numeric: tabular-nums; }
        /*
          正在填写的那一节：整节高亮。
          - 底色明显加深（要一眼区别于上面那两档交替底色，尤其是偶数节本来的淡蓝）
          - 蓝色竖条只画在该节「合并后的序号格」上：那个格子的 rowSpan = 整节行数，
            一条阴影就正好覆盖整节高度。不要画在 td:first-child 上 —— 后续行的首格是「测量点1」，
            位置不同，会画出两条错位的竖条。
          优先级高于交替底色与 hover，避免高亮被 hover 打断。
        */
        .kiln-page .ant-table-tbody > tr.kiln-sec-active > td { background: #c9e2ff !important; }
        .kiln-page .ant-table-tbody > tr.kiln-sec-active > td:first-child[rowspan] { box-shadow: inset 4px 0 0 0 #1677ff; }
        .kiln-page .kiln-empty { color: #bfbfbf; }
        .kiln-page .kiln-wear-normal { color: #262626; font-weight: 500; }
        .kiln-page .kiln-wear-danger { color: #cf1322; font-weight: 600; }
        /* 该组尚未填全（数据完整度提示）：蓝色。超阈值/磨损为负时一律用红色（.kiln-wear-danger 优先级更高） */
        .kiln-page .kiln-wear-partial { color: #1677ff; font-weight: 500; }
        .kiln-page .kiln-input-warn { background: #fffbe6 !important; box-shadow: inset 0 0 0 1px #faad14 !important; border-radius: 3px; }
        /*
          该组被「正式判定为异常」（磨损量超原厚 1/3，或磨损量为负的异常增厚）：该组四个测点数值一并标红。
          必须带 !important —— antd 的 .ant-input 自带 color 规则，普通声明会被它盖掉（同 .kiln-input-warn 的做法）。
          与上面的黄框可以叠加：黄框 = 单个测点超原厚 1.5 倍（多半是录入问题），红字 = 整组磨损超限。
        */
        .kiln-page .kiln-measure-danger { color: #cf1322 !important; font-weight: 600; }
        .kiln-page .kiln-th { display: inline-flex; align-items: center; gap: 2px; }
        .kiln-page .kiln-bulk-btn { color: #1677ff; opacity: .55; }
        .kiln-page .kiln-bulk-btn:hover { opacity: 1; }
        .kiln-page input[type=number]::-webkit-outer-spin-button,
        .kiln-page input[type=number]::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
        .kiln-title { text-align: center; font-size: 20px; font-weight: 600; letter-spacing: 2px; margin: 0 0 14px; }
        .kiln-field-label { margin-bottom: 4px; font-size: 13px; color: #666; }
        .kiln-notes {
          white-space: pre-wrap; font-size: 13px; color: #595959; line-height: 1.9;
          background: #fafafa; border: 1px solid #f0f0f0; border-radius: 6px; padding: 12px 14px;
        }
        .kiln-photo-item { position: relative; display: inline-block; }
        .kiln-photo-remove {
          position: absolute; top: -8px; right: -8px; background: #fff;
          border-radius: 50%; box-shadow: 0 1px 4px rgba(0,0,0,0.15);
        }
        .kiln-photo-uploader {
          width: 96px; height: 96px; display: flex; flex-direction: column;
          align-items: center; justify-content: center; gap: 4px;
          border: 1px dashed #d9d9d9; border-radius: 6px; cursor: pointer;
          background: #fafafa; transition: border-color .2s;
        }
        .kiln-photo-uploader:hover { border-color: #1677ff; }
      `}</style>

      <Modal
        className="kiln-page"
        title={title}
        open={open}
        width={1200}
        centered
        destroyOnHidden
        maskClosable={false}
        onCancel={onClose}
        footer={readOnly ? (
          <Space>
            {canExport && <Button icon={<DownloadOutlined />} onClick={handleExport}>导出 Excel</Button>}
            <Button icon={<PrinterOutlined />} onClick={handlePrint}>打印</Button>
            <Button type="primary" onClick={onClose}>关闭</Button>
          </Space>
        ) : (
          <Space>
            <Button onClick={onClose}>取消</Button>
            {canEdit && (
              <Button type="primary" icon={<SaveOutlined />} loading={saving} onClick={handleSave}>
                {mode === 'edit' ? '保存修改' : '保存到台账'}
              </Button>
            )}
          </Space>
        )}
      >
        <h2 className="kiln-title">{PAGE_TITLE}</h2>

        {draftHint && (
          <Alert type="info" showIcon style={{ marginBottom: 10 }} message={draftHint} />
        )}

        {!readOnly && (
          <Space wrap style={{ marginBottom: 12 }}>
            {canConfig && <Button icon={<SettingOutlined />} onClick={openSettings}>节段设置</Button>}
            {canEdit && (
              <Popconfirm title="确定清空全部实测值？节段定义与说明文字保留。" onConfirm={clearAll}>
                <Button icon={<ClearOutlined />} danger>清空实测值</Button>
              </Popconfirm>
            )}
            {canExport && <Button icon={<DownloadOutlined />} onClick={handleExport}>导出 Excel</Button>}
            <Button icon={<PrinterOutlined />} onClick={handlePrint}>打印</Button>
          </Space>
        )}

        <div style={{
          marginBottom: 6, fontSize: 12, color: '#8c8c8c',
          display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap'
        }}>
          <Tag color="blue" style={{ marginRight: 0 }}>每节 3 行</Tag>
          <span>共 {sections.length} 节段 / {stats.total} 组测点</span>
          <span>·</span>
          <span>
            首行「{rows[0]?.section?.name || '—'}」→ 末行「{rows[rows.length - 1]?.section?.name || '—'}」
          </span>
          <span style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Tooltip title="录入时默认倒序（窑头 → 窑尾），查看时默认正序（窑尾 → 窑头）。切换只改变表格显示顺序，序号、保存内容以及导出/打印一律保持正序。">
              <span style={{ borderBottom: '1px dashed #d9d9d9', cursor: 'help' }}>节段顺序</span>
            </Tooltip>
            <Segmented
              size="small"
              value={reversed ? 'desc' : 'asc'}
              onChange={setOrderOverride}
              options={[
                { label: '正序', value: 'asc' },
                { label: '倒序', value: 'desc' }
              ]}
            />
          </span>
        </div>

        <div style={{ marginBottom: 10, fontSize: 12, color: '#8c8c8c' }}>
          已填 {stats.filled}/{stats.total} 组测点
          {stats.over > 0 && <Tag color="orange" style={{ marginLeft: 8 }}>{stats.over} 处超原厚度 1.5 倍</Tag>}
          {stats.warn > 0 && <Tag color="red" style={{ marginLeft: 8 }}>{stats.warn} 组磨损量超原厚度 {WEAR_WARN_LABEL}</Tag>}
          {stats.negative > 0 && <Tag color="red" style={{ marginLeft: 8 }}>{stats.negative} 组磨损量为负</Tag>}
        </div>

        {!readOnly && (
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 10 }}
            message="录入提示"
            description={`测量点输入范围 0~${MAX_MEASURE}mm、精度 0.1；Tab 横向跳转、回车跳到下一行同列；点击表头右侧的「向下箭头」可给该列空白单元格批量填值。`}
          />
        )}

        {/*
          用一层 div 接管焦点事件（React 的 onFocus/onBlur 走 focusin/focusout，是冒泡的）：
          - 焦点进入某一行 → 拿到该行的 data-section-id → 整节高亮
          - 焦点离开整个表格区域才清除（用 relatedTarget 判断），这样同一节内从一格点到另一格不会闪
        */}
        <div
          onFocus={(e) => {
            const sec = e.target?.closest?.('[data-section-id]')?.getAttribute('data-section-id')
            if (sec) setActiveSectionId(sec)
          }}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget)) setActiveSectionId(null)
          }}
        >
          <Table
            rowKey="key"
            size="small"
            bordered
            loading={loading}
            dataSource={rows}
            columns={columns}
            pagination={false}
            scroll={{ x: 912, y: 460 }}
            // 相邻节交替底色：按真实序号（sectionIndex）取奇偶，所以切换正序/倒序时配色不会错乱
            rowClassName={(r) => (r.sectionIndex % 2 === 0 ? 'kiln-row-a' : 'kiln-row-b')
              + (r.sectionId === activeSectionId ? ' kiln-sec-active' : '')}
            onRow={(r) => ({ 'data-section-id': r.sectionId })}
            locale={{ emptyText: '暂无节段，请在「节段设置」中添加' }}
          />
        </div>

        {/* 现场检测图片：点击 / 拖拽 / Ctrl+V 粘贴（整条记录一份；查看态只读） */}
        {!(readOnly && photos.length === 0) && (
          <div style={{ marginTop: 16 }}>
            <div className="kiln-field-label">
              现场检测图片
              <span style={{ color: '#8c8c8c' }}>
                　{readOnly ? `共 ${photos.length} 张` : '可多张，支持点击、拖拽、Ctrl+V 粘贴上传'}
              </span>
            </div>
            <div
              className="kiln-photo-drop"
              onDragOver={handlePhotoDragOver}
              onDragEnter={handlePhotoDragOver}
              onDragLeave={handlePhotoDragLeave}
              onDrop={handlePhotoDrop}
              style={{
                border: `1px dashed ${photoDragging ? '#1677ff' : '#d9d9d9'}`,
                borderRadius: 6,
                padding: 8,
                background: photoDragging ? '#e6f7ff' : '#fafafa',
                minHeight: 96,
                transition: 'border-color .2s, background .2s'
              }}
            >
              <Image.PreviewGroup>
                <Space size={8} wrap align="start">
                  {photos.map((url, i) => (
                    <div key={`${url}-${i}`} className="kiln-photo-item">
                      <Image
                        src={url}
                        width={96}
                        height={96}
                        style={{ objectFit: 'cover', borderRadius: 6, border: '1px solid #e8e8e8' }}
                      />
                      {!readOnly && canEdit && (
                        <Button
                          type="text" danger size="small" icon={<DeleteOutlined />}
                          className="kiln-photo-remove"
                          title="删除这张图片"
                          onClick={() => removePhoto(url)}
                        />
                      )}
                    </div>
                  ))}
                  {!readOnly && canEdit && (
                    <>
                      {/*
                        自建隐藏 file input，不用 antd <Upload>：
                        Upload（rc-upload）自带拖拽能力，拖到这个方块上时它会先处理一次 drop，
                        而整块拖拽区的 onDrop 又处理一次 —— 结果一张图被传成两张。
                      */}
                      <input
                        ref={photoInputRef}
                        type="file"
                        accept="image/*"
                        multiple
                        style={{ display: 'none' }}
                        onChange={handlePhotoInputChange}
                      />
                      <div
                        className="kiln-photo-uploader"
                        role="button"
                        tabIndex={0}
                        title="点击选择图片；也可把图片直接拖进来，或按 Ctrl+V 粘贴"
                        onClick={openPhotoPicker}
                        onKeyDown={(ev) => {
                          if (ev.key === 'Enter' || ev.key === ' ') {
                            ev.preventDefault()
                            openPhotoPicker()
                          }
                        }}
                      >
                        <PlusOutlined style={{ fontSize: 22, color: '#999' }} />
                        <div style={{ fontSize: 12, color: '#999' }}>点击上传</div>
                      </div>
                    </>
                  )}
                </Space>
              </Image.PreviewGroup>
            </div>
            {photoUploading && (
              <div style={{ marginTop: 4, fontSize: 12, color: '#1677ff' }}>图片上传中…</div>
            )}
          </div>
        )}

        {/* 表尾：制表人 / 测量时间 */}
        <Divider style={{ margin: '20px 0 14px' }} />
        <Space size={40} wrap>
          <div>
            <div className="kiln-field-label">制表人</div>
            <Input
              placeholder="制表人" style={{ width: 200 }}
              readOnly={readOnly}
              value={header.drafter}
              onChange={e => setHeader(h => ({ ...h, drafter: e.target.value }))}
            />
          </div>
          <div>
            <div className="kiln-field-label">测量时间</div>
            <DatePicker
              style={{ width: 200 }}
              disabled={readOnly}
              value={header.measureDate}
              onChange={v => setHeader(h => ({ ...h, measureDate: v }))}
            />
          </div>
        </Space>

        {/* 底部说明区 */}
        <Divider style={{ margin: '20px 0 14px' }}>监测点定义及测量说明</Divider>
        <div className="kiln-notes">{notes}</div>

        {/* 节段设置抽屉（编辑的是全局设置那一份，与「配置与看板 → 窑筒体节段」同源） */}
        <Drawer
          title="节段设置（全系统统一）"
          width={880}
          open={setOpen}
          onClose={() => setSetOpen(false)}
          extra={canConfig ? (
            <Space>
              <Button icon={<UndoOutlined />} onClick={resetSettings}>恢复默认</Button>
              <Button type="primary" onClick={saveSettings}>保存</Button>
            </Space>
          ) : null}
        >
          <KilnShellSectionEditor
            defs={draftSections}
            onDefsChange={setDraftSections}
            notes={draftNotes}
            onNotesChange={setDraftNotes}
            reversed={reversed}
            readOnly={!canConfig}
            noticeExtra={mode === 'edit' ? (
              <div style={{ color: '#d46b08' }}>
                注意：当前正在编辑一条已保存的记录，点「保存」会同时把<strong>这条记录</strong>的节段定义与说明文字
                更新为以上内容（已录实测值按节段位置保留）；其他历史记录不受影响。
              </div>
            ) : null}
          />
        </Drawer>

        {/* 整列批量填充 */}
        <Modal
          title={bulkColumn ? `整列填充 — ${POINT_LABELS[POINT_KEYS.indexOf(bulkColumn)]}` : '整列填充'}
          open={!!bulkColumn}
          centered
          onOk={applyBulk}
          onCancel={() => setBulkColumn(null)}
          okText="填入空白单元格"
          cancelText="取消"
        >
          <div className="kiln-field-label">填充值（只写入该列尚未填写的单元格）</div>
          <Input
            type="number" min={0} max={MAX_MEASURE} placeholder="如 38.5"
            value={bulkValue}
            onChange={e => setBulkValue(e.target.value)}
            onPressEnter={applyBulk}
          />
        </Modal>

        {contextHolder}
      </Modal>
    </>
  )
}
