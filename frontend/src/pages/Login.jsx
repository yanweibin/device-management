import React, { useEffect, useState } from 'react'
import { Form, Input, Button, Alert, Typography } from 'antd'
import { UserOutlined, LockOutlined, SafetyCertificateOutlined } from '@ant-design/icons'
import { useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../contexts/AuthContext'
import { getFirstAccessiblePath, findRoute } from '../routeConfig'

const { Title } = Typography

/**
 * 登录页：账号密码登录。
 * 登录成功后优先回到来源页面；来源无权限或不存在时跳转到第一个有权限的模块。
 */
export default function Login() {
  const { login, isAuthenticated, loading, hasPermission } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [form] = Form.useForm()
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState('')
  const [reason, setReason] = useState(() => new URLSearchParams(location.search).get('reason') || '')

  useEffect(() => {
    if (loading || !isAuthenticated) return
    const from = location.state?.from
    // 仅当来源页面在路由表中且当前登录账号有权限时才回到来源页，
    // 避免上一个账号退出后残留的 from（如 /system/accounts）把无权限的新账号带到 403 页面
    const fromPath = typeof from === 'string' ? from.split('?')[0] : ''
    const fromRoute = fromPath ? findRoute(fromPath) : null
    const target =
      fromRoute && hasPermission(fromRoute.permission)
        ? from
        : getFirstAccessiblePath(hasPermission)
    navigate(target || '/dashboard', { replace: true })
  }, [loading, isAuthenticated, navigate, location.state, hasPermission])

  const handleFinish = async (values) => {
    setSubmitting(true)
    setErrorMsg('')
    try {
      await login(values.username.trim(), values.password)
    } catch (e) {
      const msg = e?.response?.data?.message || e?.message || '登录失败，请稍后重试'
      setErrorMsg(msg)
      form.setFieldsValue({ password: '' })
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'linear-gradient(135deg, #001529 0%, #0b3a70 48%, #1677ff 100%)',
      padding: 24,
      position: 'relative',
      overflow: 'hidden'
    }}>
      <div style={{
        position: 'absolute',
        inset: 0,
        backgroundImage: 'radial-gradient(rgba(255,255,255,0.10) 1px, transparent 1px)',
        backgroundSize: '28px 28px',
        pointerEvents: 'none'
      }} />
      <div style={{
        width: 420,
        maxWidth: '100%',
        background: '#fff',
        borderRadius: 12,
        padding: '36px 36px 28px',
        boxShadow: '0 18px 48px rgba(0, 0, 0, 0.35)',
        position: 'relative',
        zIndex: 1
      }}>
        <div style={{ textAlign: 'center', marginBottom: 28 }}>
          <div style={{
            width: 56,
            height: 56,
            margin: '0 auto 12px',
            borderRadius: 12,
            background: 'linear-gradient(135deg, #1677ff, #0958d9)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff',
            fontSize: 28
          }}>
            <SafetyCertificateOutlined />
          </div>
          <Title level={3} style={{ marginBottom: 4 }}>设备管理系统</Title>
        </div>

        {reason === 'expired' && (
          <Alert type="warning" showIcon message="登录已过期，请重新登录" style={{ marginBottom: 16 }} closable onClose={() => setReason('')} />
        )}
        {reason === 'disabled' && (
          <Alert type="error" showIcon message="账号已被禁用，请联系管理员" style={{ marginBottom: 16 }} closable onClose={() => setReason('')} />
        )}
        {errorMsg && (
          <Alert type="error" showIcon message={errorMsg} style={{ marginBottom: 16 }} />
        )}

        <Form form={form} layout="vertical" onFinish={handleFinish} size="large" autoComplete="off">
          <Form.Item
            name="username"
            label="登录账号"
            rules={[{ required: true, message: '请输入登录账号' }]}
          >
            <Input
              prefix={<UserOutlined style={{ color: '#8c8c8c' }} />}
              placeholder="请输入登录账号"
              autoFocus
              allowClear
            />
          </Form.Item>
          <Form.Item
            name="password"
            label="登录密码"
            rules={[{ required: true, message: '请输入登录密码' }]}
          >
            <Input.Password
              prefix={<LockOutlined style={{ color: '#8c8c8c' }} />}
              placeholder="请输入登录密码"
            />
          </Form.Item>
          <Form.Item style={{ marginTop: 8, marginBottom: 12 }}>
            <Button type="primary" htmlType="submit" block loading={submitting}>
              登 录
            </Button>
          </Form.Item>
        </Form>

        <div style={{ textAlign: 'center', color: '#8c8c8c', fontSize: 12 }}>
          未分配账号或忘记密码，请联系系统管理员
        </div>
      </div>
    </div>
  )
}
