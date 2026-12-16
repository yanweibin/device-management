import React, { useCallback, useEffect, useState } from 'react'
import { Card, Button, Space, Tag, message } from 'antd'
import { SaveOutlined, UndoOutlined, ReloadOutlined } from '@ant-design/icons'
import KilnShellSectionEditor from './KilnShellSectionEditor'
import { useAuth } from '../../contexts/AuthContext'
import {
  loadGlobalSectionSettings, saveSectionDefs, clearSavedSectionDefs,
  saveNotes, clearSavedNotes, defsToDraft, sameDefs, DEFAULT_SECTIONS, DEFAULT_NOTES
} from './kilnShellShared'

// ============================================================
// 窑筒体节段设置（全局）
//
// 节段定义与底部说明文字都是「本台窑的固有参数」，全系统只保留一份：
// 在这里改完保存，以后每次新增录入都自动沿用；已保存的历史记录不受影响。
//
// 落盘在 localStorage（无后端表）：SECTION_DEFS_KEY + NOTES_KEY。
// ============================================================
export default function KilnShellSectionSettings() {
  const { hasPermission } = useAuth()
  const canConfig = hasPermission('inspection:config')
  const [messageApi, contextHolder] = message.useMessage()
  const [draftDefs, setDraftDefs] = useState([])
  const [draftNotes, setDraftNotes] = useState('')
  const [loaded, setLoaded] = useState(null)   // 最近一次从存储读到的状态，用于判断「有未保存修改」

  const load = useCallback(() => {
    const g = loadGlobalSectionSettings()
    setDraftDefs(defsToDraft(g.defs))
    setDraftNotes(g.notes)
    setLoaded({ defs: g.defs, notes: g.notes, defsCustomized: g.defsCustomized, notesCustomized: g.notesCustomized })
  }, [])

  useEffect(() => { load() }, [load])

  const defsCustom = !sameDefs(draftDefs, DEFAULT_SECTIONS)
  const notesCustom = (draftNotes || '') !== DEFAULT_NOTES
  const dirty = !!loaded && (!sameDefs(draftDefs, loaded.defs) || (draftNotes || '') !== (loaded.notes || ''))

  const handleSave = () => {
    if (draftDefs.length === 0) {
      messageApi.warning('至少保留一个节段')
      return
    }
    if (defsCustom) saveSectionDefs(draftDefs)
    else clearSavedSectionDefs()
    if (notesCustom) saveNotes(draftNotes)
    else clearSavedNotes()
    load()
    messageApi.success(defsCustom || notesCustom
      ? '已保存为全局设置，以后每次新增录入都会沿用'
      : '已保存：当前与出厂默认值一致，以后每次新增录入都用出厂默认值')
  }

  const handleReset = () => {
    setDraftDefs(defsToDraft(DEFAULT_SECTIONS))
    setDraftNotes(DEFAULT_NOTES)
    messageApi.info('已填入出厂默认值，点「保存」后生效')
  }

  return (
    <div className="kiln-section-settings">
      {contextHolder}
      <Card
        size="small"
        style={{ borderRadius: 8 }}
        title={(
          <Space wrap size={8}>
            <span>窑筒体节段设置（全系统统一）</span>
            {defsCustom ? <Tag color="blue">节段定义：已自定义</Tag> : <Tag>节段定义：出厂默认</Tag>}
            {notesCustom ? <Tag color="blue">说明文字：已自定义</Tag> : <Tag>说明文字：出厂默认</Tag>}
            {dirty && <Tag color="orange">有未保存的修改</Tag>}
          </Space>
        )}
        extra={(
          <Space>
            <Button icon={<ReloadOutlined />} onClick={load}>放弃修改</Button>
            {canConfig && (
              <>
                <Button icon={<UndoOutlined />} onClick={handleReset}>恢复默认</Button>
                <Button type="primary" icon={<SaveOutlined />} onClick={handleSave}>保存</Button>
              </>
            )}
          </Space>
        )}
      >
        <KilnShellSectionEditor
          defs={draftDefs}
          onDefsChange={setDraftDefs}
          notes={draftNotes}
          onNotesChange={setDraftNotes}
          readOnly={!canConfig}
        />
      </Card>
    </div>
  )
}
