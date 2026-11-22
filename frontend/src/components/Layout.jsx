import React, { useState } from 'react'
import { Layout as AntLayout, Menu, theme, Input, Button } from 'antd'
import { useNavigate, useLocation } from 'react-router-dom'
import TabWorkbench from './TabWorkbench'
import {
  DashboardOutlined,
  ToolOutlined,
  ApartmentOutlined,
  TeamOutlined,
  FileTextOutlined,
  SettingOutlined,
  SafetyOutlined,
  ClusterOutlined,
  CheckCircleOutlined,
  UnorderedListOutlined,
  ThunderboltOutlined,
  CarOutlined,
  AppstoreOutlined,
  NotificationOutlined,
  DatabaseOutlined,
  HistoryOutlined,
  ProfileOutlined,
  SafetyCertificateOutlined,
  ContainerOutlined,
  ScheduleOutlined,
  FireOutlined
} from '@ant-design/icons'

const { Header, Sider, Content } = AntLayout

const menuItems = [
  { key: '/dashboard', icon: <DashboardOutlined />, label: '系统概览' },
  {
    key: 'equipment-group',
    icon: <ApartmentOutlined />,
    label: '设备台账',
    children: [
      { key: '/equipment', icon: <UnorderedListOutlined />, label: '设备清单' },
      { key: '/equipment-tree', icon: <ClusterOutlined />, label: '设备树浏览' },
      { key: '/generic-equipment', icon: <AppstoreOutlined />, label: '通用设备库' },
    ]
  },
  {
    key: 'maintenance-group',
    icon: <ToolOutlined />,
    label: '维护管理',
    children: [
      { key: '/overhaul', icon: <SafetyOutlined />, label: '检修管理' },
      { key: '/acceptance', icon: <CheckCircleOutlined />, label: '验收单管理' },
      { key: '/notices', icon: <NotificationOutlined />, label: '施工通知单' },
      { key: '/spare-parts-overview', icon: <DatabaseOutlined />, label: '备品备件总览' },
      { key: '/emergency-repair', icon: <ThunderboltOutlined />, label: '抢修记录' },
      { key: '/crane-usage', icon: <CarOutlined />, label: '吊车使用记录' },
      { key: '/spare-parts', icon: <AppstoreOutlined />, label: '备件目录' },
    ]
  },
  {
    key: 'inspection-group',
    icon: <ProfileOutlined />,
    label: '检查台账',
    children: [
      { key: '/inspection', icon: <ProfileOutlined />, label: '五大风机测厚台账' },
      { key: '/inspection/chimney', icon: <ProfileOutlined />, label: '烟囱厚度检测' },
      { key: '/inspection/kiln-shell', icon: <ProfileOutlined />, label: '窑筒体厚度测量' },
      { key: '/inspection/config', icon: <SettingOutlined />, label: '配置与看板' },
    ]
  },
  {
    key: 'special-equipment-group',
    icon: <SafetyCertificateOutlined />,
    label: '特种设备管理',
    children: [
      { key: '/special-equipment/air-tank', icon: <ContainerOutlined />, label: '储气罐管理' },
      { key: '/special-equipment/safety-valve', icon: <SafetyCertificateOutlined />, label: '安全阀管理' },
      { key: '/special-equipment/pressure-gauge', icon: <DashboardOutlined />, label: '压力表管理' },
      { key: '/special-equipment/boiler', icon: <FireOutlined />, label: '锅炉台账' },
      { key: '/special-equipment/boiler-external-inspection', icon: <SafetyCertificateOutlined />, label: '锅炉外部检验' },
      { key: '/special-equipment/boiler-internal-inspection', icon: <ToolOutlined />, label: '锅炉内部检验' },
      { key: '/special-equipment/inspection-cycle-config', icon: <ScheduleOutlined />, label: '定检周期配置' },
    ]
  },
  { key: '/supplier', icon: <TeamOutlined />, label: '合作单位' },
  { key: '/contract', icon: <FileTextOutlined />, label: '合同管理' },
  {
    key: 'system-group',
    icon: <SettingOutlined />,
    label: '系统管理',
    children: [
      { key: '/system/field-management', label: '字段管理' },
      { key: '/system/param-templates', label: '参数模板' },
      { key: '/system/device-category', label: '设备类型映射' },
      { key: '/system/operation-logs', icon: <HistoryOutlined />, label: '操作日志' },
    ]
  },
]

/**
 * 内容区域组件（Header + TabWorkbench）。
 *
 * 使用 React.memo 包裹：当 Layout 因 location 变化重渲染时，
 * 只要 collapsed 和 token 未变化，内容区域不会触发二次重渲染。
 * Token 来自于 theme.useToken()，在主题未变化时引用稳定。
 */
const ContentArea = React.memo(function ContentArea({ collapsed, token }) {
  const siderWidth = collapsed ? 80 : 220

  return (
    <AntLayout style={{ marginLeft: siderWidth }}>
      <Header style={{
        background: token.colorBgContainer,
        padding: '0 24px',
        display: 'flex',
        alignItems: 'center',
        boxShadow: '0 1px 4px rgba(0,21,41,.08)',
        fontSize: 16,
        fontWeight: 600,
        color: '#1a1a1a'
      }}>
        设备管理系统
        <div style={{ flex: 1 }} />
        <Input
          placeholder="请输入操作人姓名"
          style={{ width: 160 }}
          defaultValue={sessionStorage.getItem('currentUser') || ''}
          onBlur={e => { if (e.target.value.trim()) sessionStorage.setItem('currentUser', e.target.value.trim()) }}
          onPressEnter={e => { if (e.target.value.trim()) { sessionStorage.setItem('currentUser', e.target.value.trim()); e.target.blur() } }}
        />
      </Header>

      <Content style={{ margin: '24px', overflowY: 'auto', display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
        <TabWorkbench />
      </Content>
    </AntLayout>
  )
})

export default function Layout() {
  const [collapsed, setCollapsed] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()
  const { token } = theme.useToken()

  const selectedKey = location.pathname

  const handleMenuClick = ({ key }) => {
    // 仅对真实路由（以 / 开头）进行导航，分组标题点击仅用于展开/收起
    if (typeof key === 'string' && key.startsWith('/')) {
      navigate(key)
    }
  }

  return (
    <AntLayout style={{ height: '100vh', overflow: 'hidden' }}>
      <Sider
        collapsible
        collapsed={collapsed}
        onCollapse={setCollapsed}
        width={220}
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          height: '100vh',
          zIndex: 100,
          background: '#001529',
          overflow: 'auto'
        }}
      >
        <div style={{
          height: 64,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#fff',
          fontSize: collapsed ? 14 : 18,
          fontWeight: 700,
          borderBottom: '1px solid rgba(255,255,255,0.1)',
          letterSpacing: 1
        }}>
          {collapsed ? '设管' : '设备管理系统'}
        </div>
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[selectedKey]}
          defaultOpenKeys={['equipment-group', 'maintenance-group']}
          items={menuItems}
          onClick={handleMenuClick}
          style={{ marginTop: 8 }}
        />
      </Sider>

      <ContentArea collapsed={collapsed} token={token} />
    </AntLayout>
  )
}
