import React, { useState } from 'react'
import { Tabs } from 'antd'
import { NotificationOutlined, SafetyCertificateOutlined } from '@ant-design/icons'
import NoticeList from './NoticeList'
import SafetyPermitList from './SafetyPermitList'

/**
 * 施工通知单 + 安全许可单 统一入口页。
 * 两者成对关系、共用字段，合并在同一页面，用 Tabs 切换视角。
 */
export default function NoticePermitPage() {
  const [activeKey, setActiveKey] = useState(
    () => sessionStorage.getItem('noticePermitTab') || 'notice'
  )

  const handleChange = (key) => {
    setActiveKey(key)
    sessionStorage.setItem('noticePermitTab', key)
  }

  return (
    <div style={{ padding: 16 }}>
      <Tabs
        activeKey={activeKey}
        onChange={handleChange}
        items={[
          {
            key: 'notice',
            label: <span><NotificationOutlined /> 施工通知单</span>,
            children: <NoticeList />,
          },
          {
            key: 'permit',
            label: <span><SafetyCertificateOutlined /> 安全许可单</span>,
            children: <SafetyPermitList />,
          },
        ]}
      />
    </div>
  )
}
