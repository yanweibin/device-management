import React, { useState } from 'react'
import { Tabs, Segmented } from 'antd'
import { SettingOutlined, FundOutlined, ProfileOutlined } from '@ant-design/icons'
import StandardConfig from './StandardConfig'
import WearDashboard from './WearDashboard'
import ChimneyWearModule from './ChimneyWearModule'
import KilnShellSectionSettings from './KilnShellSectionSettings'
import { INSPECTION_ITEM_TYPE, CHIMNEY_ITEM_TYPE } from '../../api/inspection'

/**
 * 检查台账「配置与看板」合并页
 * Tab 切换：标准值配置 / 磨损看板 / 窑筒体节段
 * 磨损看板内可切换检查项类型：五大风机测厚 / 烟囱磨损
 */
export default function ConfigDashboard({ checkItemType = INSPECTION_ITEM_TYPE }) {
  const [activeKey, setActiveKey] = useState('standard')
  const [wearType, setWearType] = useState(INSPECTION_ITEM_TYPE)
  // 每次切回「窑筒体节段」都重新挂载：全局设置可能在录入弹窗里被改过，重挂载才能读到最新值
  const [settingsKey, setSettingsKey] = useState(0)

  const handleTabChange = (key) => {
    setActiveKey(key)
    if (key === 'kiln-shell-sections') setSettingsKey(n => n + 1)
  }

  return (
    <div className="page-container">
      <Tabs
        activeKey={activeKey}
        onChange={handleTabChange}
        items={[
          {
            key: 'standard',
            label: (<span><SettingOutlined /> 标准值配置</span>),
            children: <StandardConfig checkItemType={checkItemType} />
          },
          {
            key: 'dashboard',
            label: (<span><FundOutlined /> 磨损看板</span>),
            children: (
              <div>
                <div style={{ marginBottom: 12 }}>
                  <Segmented
                    value={wearType}
                    onChange={setWearType}
                    options={[
                      { label: '五大风机测厚', value: INSPECTION_ITEM_TYPE },
                      { label: '烟囱磨损', value: CHIMNEY_ITEM_TYPE }
                    ]}
                  />
                </div>
                {wearType === CHIMNEY_ITEM_TYPE
                  ? <ChimneyWearModule />
                  : <WearDashboard checkItemType={INSPECTION_ITEM_TYPE} />}
              </div>
            )
          },
          {
            key: 'kiln-shell-sections',
            label: (<span><ProfileOutlined /> 窑筒体节段</span>),
            children: <KilnShellSectionSettings key={settingsKey} />
          }
        ]}
      />
    </div>
  )
}
