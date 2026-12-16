import React, { useMemo, useState } from 'react'
import {
  Layout as AntLayout, Menu, theme, Form, Modal, Dropdown, Avatar, Tag, Result, Button, message, Input
} from 'antd'
import { useNavigate, useLocation } from 'react-router-dom'
import TabWorkbench from './TabWorkbench'
import { useAuth } from '../contexts/AuthContext'
import { findRoute, getFirstAccessiblePath } from '../routeConfig'
import { authApi } from '../api/auth'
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
  FireOutlined,
  UserOutlined,
  KeyOutlined,
  LockOutlined,
  LogoutOutlined,
  DownOutlined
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
      { key: '/special-equipment/forklift', icon: <CarOutlined />, label: '叉车管理' },
      { key: '/special-equipment/boiler', icon: <FireOutlined />, label: '锅炉管理' },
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
      { key: '/system/accounts', icon: <UserOutlined />, label: '账号管理' },
      { key: '/system/groups', icon: <KeyOutlined />, label: '分组权限' },
      { key: '/system/field-management', label: '字段管理' },
      { key: '/system/param-templates', label: '参数模板' },
      { key: '/system/device-category', label: '设备类型映射' },
      { key: '/system/operation-logs', icon: <HistoryOutlined />, label: '操作日志' },
    ]
  },
]

/** 根据当前用户权限过滤侧边栏菜单：无权限的菜单项隐藏，空分组隐藏 */
function filterMenusByPermission(items, hasPermission) {
  return items
    .map((item) => {
      if (item.children) {
        const children = item.children.filter((child) => {
          const route = findRoute(child.key)
          return !route || hasPermission(route.permission)
        })
        if (children.length === 0) return null
        return { ...item, children }
      }
      const route = findRoute(item.key)
      return !route || hasPermission(route.permission) ? item : null
    })
    .filter(Boolean)
}

/**
 * 内容区域组件（Header + 用户菜单 + TabWorkbench）。
 */
function ContentArea({ collapsed, token, children }) {
  return (
    <AntLayout style={{ marginLeft: collapsed ? 80 : 220, transition: 'margin-left 0.2s' }}>
      <Header style={{
        background: token.colorBgContainer,
        padding: '0 24px',
        display: 'flex',
        alignItems: 'center',
        boxShadow: '0 1px 4px rgba(0,21,41,.08)',
        fontSize: 16,
        fontWeight: 600,
        color: '#1a1a1a',
        height: 64,
        lineHeight: '64px'
      }}>
        设备管理系统
        <div style={{ flex: 1 }} />
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>{children}</div>
      </Header>

      <Content style={{ margin: '24px', overflowY: 'auto', display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
        <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
          <ContentBody />
        </div>
      </Content>
    </AntLayout>
  )
}

/**
 * 内容主体：按当前路由所需权限决定渲染标签工作台还是 403 提示。
 */
function ContentBody() {
  const { hasPermission, user, permissions } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const currentRoute = findRoute(location.pathname)
  const allowed = !currentRoute || hasPermission(currentRoute.permission)
  const firstPath = getFirstAccessiblePath(hasPermission)

  if (!allowed) {
    const noPermissions = user && !user.isAdmin && (!permissions || permissions.length === 0)
    return (
      <Result
        status="403"
        title="无权限访问"
        subTitle={noPermissions
          ? '当前账号尚未分配任何模块权限，请联系管理员授权。'
          : `当前账号无权访问「${currentRoute?.title || location.pathname}」，请联系管理员分配对应权限。`}
        extra={firstPath ? (
          <Button type="primary" onClick={() => navigate(firstPath)}>前往可访问页面</Button>
        ) : null}
        style={{ marginTop: 48 }}
      />
    )
  }
  return <TabWorkbench />
}

export default function Layout() {
  const [collapsed, setCollapsed] = useState(false)
  const [pwdOpen, setPwdOpen] = useState(false)
  const [pwdSubmitting, setPwdSubmitting] = useState(false)
  const [pwdForm] = Form.useForm()
  const navigate = useNavigate()
  const location = useLocation()
  const { token } = theme.useToken()
  const { user, hasPermission, logout } = useAuth()

  const selectedKey = location.pathname

  const visibleMenuItems = useMemo(
    () => filterMenusByPermission(menuItems, hasPermission),
    [hasPermission]
  )

  const handleMenuClick = ({ key }) => {
    // 仅对真实路由（以 / 开头）进行导航，分组标题点击仅用于展开/收起
    if (typeof key === 'string' && key.startsWith('/')) {
      navigate(key)
    }
  }

  const handleLogout = async () => {
    await logout()
    navigate('/login', { replace: true })
  }

  const openChangePassword = () => {
    pwdForm.resetFields()
    setPwdOpen(true)
  }

  const handleChangePassword = async () => {
    let values
    try {
      values = await pwdForm.validateFields()
    } catch {
      return
    }
    setPwdSubmitting(true)
    try {
      await authApi.changePassword({ oldPassword: values.oldPassword, newPassword: values.newPassword })
      message.success('密码修改成功，其他设备上的登录会话已失效')
      setPwdOpen(false)
      pwdForm.resetFields()
    } catch (e) {
      if (!e?.response) {
        message.error(e?.message || '密码修改失败')
      }
    } finally {
      setPwdSubmitting(false)
    }
  }

  const userMenuItems = [
    {
      key: 'info',
      disabled: true,
      label: (
        <div style={{ lineHeight: 1.6 }}>
          <div style={{ fontWeight: 600, color: '#1a1a1a' }}>{user?.operatorName || user?.username}</div>
          <div style={{ fontSize: 12, color: '#8c8c8c' }}>
            账号：{user?.username} · {user?.isAdmin ? '超级管理员' : (user?.groupName || '未分组')}
          </div>
        </div>
      ),
    },
    { type: 'divider' },
    { key: 'password', icon: <LockOutlined />, label: '修改密码', onClick: openChangePassword },
    { key: 'logout', icon: <LogoutOutlined />, label: '退出登录', danger: true, onClick: handleLogout },
  ]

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
          defaultOpenKeys={['equipment-group', 'maintenance-group', 'system-group']}
          items={visibleMenuItems}
          onClick={handleMenuClick}
          style={{ marginTop: 8 }}
        />
      </Sider>

      <ContentArea collapsed={collapsed} token={token}>
        {
          <Dropdown menu={{ items: userMenuItems }} trigger={['click']} placement="bottomRight">
            <span style={{
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              fontWeight: 500,
              fontSize: 14,
              color: '#1a1a1a',
              userSelect: 'none'
            }}>
              <Avatar size="small" style={{ background: '#1677ff' }} icon={<UserOutlined />} />
              <span>{user?.operatorName || user?.username}</span>
              <Tag color={user?.isAdmin ? 'gold' : 'blue'} style={{ marginInlineEnd: 0 }}>
                {user?.isAdmin ? '超级管理员' : (user?.groupName || '未分组')}
              </Tag>
              <DownOutlined style={{ fontSize: 11, color: '#8c8c8c' }} />
            </span>
          </Dropdown>
        }
      </ContentArea>

      <Modal
        title="修改密码"
        open={pwdOpen}
        onOk={handleChangePassword}
        onCancel={() => setPwdOpen(false)}
        confirmLoading={pwdSubmitting}
        okText="确认修改"
        cancelText="取消"
        destroyOnClose
      >
        <Form form={pwdForm} layout="vertical" style={{ marginTop: 12 }}>
          <Form.Item
            name="oldPassword"
            label="原密码"
            rules={[{ required: true, message: '请输入原密码' }]}
          >
            <Input.Password placeholder="请输入原密码" autoComplete="off" />
          </Form.Item>
          <Form.Item
            name="newPassword"
            label="新密码"
            rules={[
              { required: true, message: '请输入新密码' },
              { min: 6, max: 64, message: '密码长度需为 6-64 位' }
            ]}
          >
            <Input.Password placeholder="请输入新密码（6-64 位）" autoComplete="new-password" />
          </Form.Item>
          <Form.Item
            name="confirmPassword"
            label="确认新密码"
            dependencies={['newPassword']}
            rules={[
              { required: true, message: '请再次输入新密码' },
              ({ getFieldValue }) => ({
                validator(_, value) {
                  if (!value || getFieldValue('newPassword') === value) return Promise.resolve()
                  return Promise.reject(new Error('两次输入的新密码不一致'))
                }
              })
            ]}
          >
            <Input.Password placeholder="请再次输入新密码" autoComplete="new-password" />
          </Form.Item>
        </Form>
      </Modal>
    </AntLayout>
  )
}
