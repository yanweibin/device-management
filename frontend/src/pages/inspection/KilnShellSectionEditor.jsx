import React, { useMemo } from 'react'
import { Table, Button, Input, InputNumber, Alert, Divider, Popconfirm } from 'antd'
import { PlusOutlined, DeleteOutlined } from '@ant-design/icons'
import { nextSectionId, expectedOf } from './kilnShellShared'

// ============================================================
// 窑筒体节段定义编辑器（受控组件，不含容器与操作按钮）
//
// 同一份实现被两处复用：
//   ① 录入/编辑弹窗里的「节段设置」抽屉
//   ② 「配置与看板 → 窑筒体节段」全局设置页
// 两处编辑的都是同一份全局设置（存 localStorage），不存在"某条记录的节段设置"。
//
// 父组件拥有 draft 状态（defs / notes），自己决定按钮放哪、怎么落盘。
// ============================================================
export default function KilnShellSectionEditor({
  defs = [],
  onDefsChange,
  notes = '',
  onNotesChange,
  reversed = false,
  noticeExtra = null,
  readOnly = false
}) {
  // 抽屉/页面里的排列顺序跟随录入表格（录入态默认倒序 ⇒ 第1节在最后一行），序号仍用真实序号
  const rows = useMemo(() => {
    const list = defs.map((s, i) => ({ ...s, __no: i + 1 }))
    return reversed ? [...list].reverse() : list
  }, [defs, reversed])

  const patch = (id, key, v) => onDefsChange(defs.map(d => (d.id === id ? { ...d, [key]: v } : d)))
  const addSection = () => onDefsChange([...defs, {
    id: nextSectionId('seg-new'),
    name: '',
    span: 3,
    originalThickness: 40
  }])
  const removeSection = (id) => onDefsChange(defs.filter(d => d.id !== id))

  // 外层 div 提供稳定的作用域 class：页面上同时存在「Tab 工作台」与页面内两层 Tabs，
  // `.ant-tabs-tabpane-active` 会命中两个面板，按它取行会把别的表格算进来。
  return (
    <div className="kiln-section-editor">
      <Alert
        type="warning"
        showIcon
        style={{ marginBottom: 12 }}
        message={(
          <div style={{ lineHeight: 1.7 }}>
            <div>
              占用行数 = 该节段有几组测点，默认每节 3 行（3 组）。序号 = 节段的真实顺序（1 = 窑尾，33 = 窑头），
              本列表的排列顺序与录入表格一致（可用「节段顺序」切换正序/倒序），新增的节段排在最后（窑头侧）。
              改行数不会丢已录实测值：同一节段按组序号对应保留。
            </div>
            <div>
              <b>这是全系统统一的节段设置</b>（筒体名称 / 占用行数 / 原厚度 / 底部说明文字）：
              保存在这里之后，每次新增录入都自动沿用；已保存的历史记录不会被自动改写，要改某条历史记录请用它的「编辑」。
              要还原成出厂默认值，点「恢复默认」后再点「保存」。
            </div>
            <div>
              <b>期望厚度不用填</b>：它由原厚度自动算出（原厚度 × 2/3），改原厚度它立刻跟着变。
            </div>
            {noticeExtra}
          </div>
        )}
      />

      <Table
        rowKey="id"
        size="small"
        bordered
        pagination={false}
        dataSource={rows}
        locale={{ emptyText: '暂无节段，点下方「新增节段」添加' }}
        columns={[
          { title: '序号', width: 70, align: 'center', render: (_, r) => r.__no },
          {
            title: '筒体名称', width: 220,
            render: (_, r) => (
              <Input
                size="small" value={r.name} placeholder="如 一档轮带" disabled={readOnly}
                onChange={e => patch(r.id, 'name', e.target.value)}
              />
            )
          },
          {
            title: '占用行数', width: 100, align: 'center',
            render: (_, r) => (
              <InputNumber
                size="small" min={1} max={6} style={{ width: '100%' }} disabled={readOnly}
                value={r.span}
                onChange={v => patch(r.id, 'span', v || 1)}
              />
            )
          },
          {
            title: '原厚度mm', width: 120,
            render: (_, r) => (
              <InputNumber
                size="small" min={0} max={300} style={{ width: '100%' }} disabled={readOnly}
                value={r.originalThickness}
                onChange={v => patch(r.id, 'originalThickness', v)}
              />
            )
          },
          {
            // 自动计算，不可编辑：原厚度一改它立刻跟着变（原厚度 × 2/3）
            title: <span title="自动计算：原厚度 × 2/3，不可编辑">期望厚度mm <span style={{ color: '#8c8c8c', fontWeight: 400 }}>= 原厚×2/3</span></span>,
            width: 140, align: 'center',
            render: (_, r) => {
              const v = expectedOf(r.originalThickness)
              return (
                <span style={{ color: v === null ? '#bfbfbf' : '#1677ff', fontVariantNumeric: 'tabular-nums' }}>
                  {v === null ? '—' : v}
                </span>
              )
            }
          },
          ...(readOnly ? [] : [{
            title: '操作', width: 70, align: 'center',
            render: (_, r) => (
              <Popconfirm title="删除该节段？其已录入的实测值一并丢弃。" onConfirm={() => removeSection(r.id)}>
                <Button type="text" danger size="small" icon={<DeleteOutlined />} />
              </Popconfirm>
            )
          }])
        ]}
      />
      {!readOnly && (
        <Button block type="dashed" icon={<PlusOutlined />} style={{ marginTop: 10 }} onClick={addSection}>
          新增节段
        </Button>
      )}

      <Divider style={{ margin: '20px 0 14px' }}>底部说明文字</Divider>
      <Input.TextArea
        rows={7}
        value={notes}
        readOnly={readOnly}
        onChange={e => onNotesChange(e.target.value)}
        placeholder="监测点定义及纵横方向测量说明"
      />
    </div>
  )
}
