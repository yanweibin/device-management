import React from 'react'
import { Tooltip, Popconfirm } from 'antd'
import './specialEquipmentActions.css'

/**
 * 特种设备统一图标操作入口。
 * - 所有图标按钮统一走这里，保证尺寸/配色/状态一致。
 * - label 同时作为 Tooltip 文案与 aria-label：悬停看得见，读屏也读得清。
 * - 仅包裹视觉与提示，不改变 onClick、Popconfirm、disabled 等既有行为。
 *
 * @param icon     图标节点，如 <EyeOutlined />
 * @param label    操作名称，如「查看详情」
 * @param tone     语义色：default(墨色) | primary(青蓝) | danger(红)
 * @param onClick  点击回调，原样透传
 * @param disabled 禁用态，原样透传（权限/条件控制不改动）
 * @param active   激活态（如批量删除已选中）
 */
export function ActionIcon({ icon, label, tone = 'default', onClick, disabled = false, active = false }) {
  return (
    <Tooltip title={label} mouseEnterDelay={0.1}>
      <button
        type="button"
        className={`se-act-btn se-act-${tone}${active ? ' se-act-active' : ''}`}
        aria-label={label}
        disabled={disabled}
        onClick={onClick}
      >
        {icon}
      </button>
    </Tooltip>
  )
}

/**
 * 带二次确认的图标入口（删除 / 解除绑定）。
 * Popconfirm 行为与文案由调用方传入，保持原确认流程不变。
 */
export function ConfirmActionIcon({ icon, label, title, onConfirm, disabled = false }) {
  return (
    <Popconfirm title={title} onConfirm={onConfirm} disabled={disabled}>
      <Tooltip title={label} mouseEnterDelay={0.1}>
        <button type="button" className="se-act-btn se-act-danger" aria-label={label} disabled={disabled}>
          {icon}
        </button>
      </Tooltip>
    </Popconfirm>
  )
}
