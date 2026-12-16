import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Card, Table, Button, Input, Select, Space, Tag, Modal, Form, Switch, message, Popconfirm,
  Alert, Tree, Spin, Typography, Empty
} from 'antd'
import {
  PlusOutlined, ReloadOutlined, EditOutlined, DeleteOutlined, KeyOutlined, SafetyCertificateOutlined, SearchOutlined
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { accountApi, groupApi } from '../../api/auth'
import { useAuth } from '../../contexts/AuthContext'
import { normalizeChecked, expandCheckedKeys, collectCatalogCodes } from '../../utils/permissionTree'

const { Text } = Typography

function showBizError(e, fallback) {
  if (e?.response) return
  message.error(e?.message || fallback || '操作失败')
}

/**
 * 账号管理页：
 * - 账号列表、新增、编辑、启用/禁用、重置密码、删除；
 * - 为账号指定所属分组，并可在分组权限之外为账号单独追加独立权限。
 */
export default function AccountManagement() {
  const { user, hasPermission, refresh } = useAuth()
  const canCreate = hasPermission('account_management:create')
  const canUpdate = hasPermission('account_management:update')
  const canDelete = hasPermission('account_management:delete')
  const canResetPwd = hasPermission('account_management:reset_password')
  const canAssign = hasPermission('account_management:assign')

  const [groups, setGroups] = useState([])
  const [accounts, setAccounts] = useState([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [query, setQuery] = useState({ page: 1, pageSize: 10, keyword: '', groupId: undefined, status: undefined })
  const [keywordInput, setKeywordInput] = useState('')
  const [statusLoadingId, setStatusLoadingId] = useState(null)

  // 新增/编辑账号弹窗
  const [editOpen, setEditOpen] = useState(false)
  const [editingAccount, setEditingAccount] = useState(null)
  const [accountSaving, setAccountSaving] = useState(false)
  const [accountForm] = Form.useForm()

  // 重置密码弹窗
  const [pwdOpen, setPwdOpen] = useState(false)
  const [pwdAccount, setPwdAccount] = useState(null)
  const [pwdSaving, setPwdSaving] = useState(false)
  const [pwdForm] = Form.useForm()

  // 独立权限弹窗
  const [permCatalog, setPermCatalog] = useState([])
  const [permAllCodes, setPermAllCodes] = useState(new Set())
  const [permOpen, setPermOpen] = useState(false)
  const [permAccount, setPermAccount] = useState(null)
  const [permData, setPermData] = useState(null)
  const [permExtra, setPermExtra] = useState(new Set())
  const [permLoading, setPermLoading] = useState(false)
  const [permSaving, setPermSaving] = useState(false)

  const loadGroups = useCallback(async () => {
    try {
      const res = await accountApi.groups()
      setGroups(res.data || [])
    } catch (e) {
      showBizError(e, '加载分组失败')
    }
  }, [])

  const loadAccounts = useCallback(async (q) => {
    setLoading(true)
    try {
      const params = { page: q.page, pageSize: q.pageSize }
      if (q.keyword) params.keyword = q.keyword
      if (q.groupId != null) params.groupId = q.groupId
      if (q.status != null) params.status = q.status
      const res = await accountApi.page(params)
      setAccounts(res.data?.records || [])
      setTotal(res.data?.total || 0)
    } catch (e) {
      showBizError(e, '加载账号列表失败')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadGroups()
  }, [loadGroups])

  useEffect(() => {
    loadAccounts(query)
  }, [query, loadAccounts])

  useEffect(() => {
    let cancelled = false
    const loadCatalog = async () => {
      try {
        const res = await groupApi.catalog()
        const catalogGroups = res.data?.groups || []
        if (cancelled) return
        setPermCatalog(catalogGroups)
        setPermAllCodes(collectCatalogCodes(catalogGroups))
      } catch (e) {
        // 目录加载失败时权限弹窗会提示
      }
    }
    loadCatalog()
    return () => { cancelled = true }
  }, [])

  const reload = useCallback(() => {
    loadAccounts(query)
    loadGroups()
  }, [loadAccounts, loadGroups, query])

  const handleSearch = (value) => {
    setKeywordInput(value)
    setQuery((q) => ({ ...q, page: 1, keyword: value.trim() }))
  }

  // ---------- 状态切换 ----------
  const doUpdateStatus = async (account, status) => {
    setStatusLoadingId(account.id)
    try {
      await accountApi.updateStatus(account.id, status)
      message.success(status === 1 ? `已启用账号「${account.username}」` : `已禁用账号「${account.username}」，现有会话已失效`)
      loadAccounts(query)
    } catch (e) {
      showBizError(e, '修改状态失败')
    } finally {
      setStatusLoadingId(null)
    }
  }

  const handleToggleStatus = (account, checked) => {
    const targetStatus = checked ? 1 : 0
    if (targetStatus === 1) {
      doUpdateStatus(account, 1)
      return
    }
    Modal.confirm({
      title: `禁用账号「${account.username}」？`,
      content: '禁用后该账号将无法登录，且当前已登录的会话会立即失效。',
      okText: '确认禁用',
      okButtonProps: { danger: true },
      cancelText: '取消',
      onOk: () => doUpdateStatus(account, 0),
    })
  }

  // ---------- 新增/编辑 ----------
  const openCreate = () => {
    setEditingAccount(null)
    accountForm.resetFields()
    accountForm.setFieldsValue({ status: 1, groupId: undefined, displayName: '', remark: '' })
    setEditOpen(true)
  }

  const openEdit = (account) => {
    setEditingAccount(account)
    accountForm.resetFields()
    accountForm.setFieldsValue({
      username: account.username,
      displayName: account.displayName || '',
      groupId: account.groupId ?? undefined,
      status: account.status,
      remark: account.remark || '',
    })
    setEditOpen(true)
  }

  const submitAccount = async () => {
    let values
    try {
      values = await accountForm.validateFields()
    } catch {
      return
    }
    setAccountSaving(true)
    try {
      if (editingAccount) {
        const payload = {
          displayName: values.displayName || '',
          groupId: values.groupId ?? null,
          status: values.status,
          remark: values.remark || '',
        }
        await accountApi.update(editingAccount.id, payload)
        message.success('账号已更新')
        if (editingAccount.id === user?.id) {
          await refresh()
        }
      } else {
        await accountApi.create({
          username: (values.username || '').trim(),
          password: values.password,
          displayName: values.displayName || '',
          groupId: values.groupId ?? null,
          status: values.status,
          remark: values.remark || '',
        })
        message.success(`账号「${(values.username || '').trim()}」已创建`)
      }
      setEditOpen(false)
      accountForm.resetFields()
      reload()
    } catch (e) {
      showBizError(e, '保存账号失败')
    } finally {
      setAccountSaving(false)
    }
  }

  // ---------- 删除 ----------
  const handleDelete = async (account) => {
    try {
      await accountApi.remove(account.id)
      message.success(`账号「${account.username}」已删除`)
      reload()
    } catch (e) {
      showBizError(e, '删除账号失败')
    }
  }

  // ---------- 重置密码 ----------
  const openResetPwd = (account) => {
    setPwdAccount(account)
    pwdForm.resetFields()
    setPwdOpen(true)
  }

  const submitResetPwd = async () => {
    let values
    try {
      values = await pwdForm.validateFields()
    } catch {
      return
    }
    setPwdSaving(true)
    try {
      await accountApi.resetPassword(pwdAccount.id, values.newPassword)
      message.success(`已重置账号「${pwdAccount.username}」的密码，该账号需使用新密码重新登录`)
      setPwdOpen(false)
      pwdForm.resetFields()
    } catch (e) {
      showBizError(e, '重置密码失败')
    } finally {
      setPwdSaving(false)
    }
  }

  // ---------- 独立权限 ----------
  const openPermissions = async (account) => {
    setPermAccount(account)
    setPermData(null)
    setPermExtra(new Set())
    setPermOpen(true)
    setPermLoading(true)
    try {
      const res = await accountApi.getPermissions(account.id)
      const data = res.data
      setPermData(data)
      setPermExtra(new Set(data.extraPermissions || []))
    } catch (e) {
      showBizError(e, '加载账号权限失败')
      setPermOpen(false)
    } finally {
      setPermLoading(false)
    }
  }

  const groupPermSet = useMemo(() => new Set(permData?.groupPermissions || []), [permData])

  const permTreeData = useMemo(() => permCatalog.map((group) => ({
    key: `group:${group.groupName}`,
    selectable: false,
    title: <span style={{ fontWeight: 700 }}>{group.groupName}</span>,
    children: (group.modules || []).map((mod) => ({
      key: `module:${mod.moduleCode}`,
      selectable: false,
      title: (
        <span>
          <span style={{ fontWeight: 600 }}>{mod.moduleName}</span>
          <Text type="secondary" style={{ fontSize: 12, marginLeft: 8 }}>{mod.description}</Text>
        </span>
      ),
      children: (mod.functions || []).map((fn) => {
        const inherited = groupPermSet.has(fn.code)
        return {
          key: fn.code,
          disableCheckbox: inherited,
          title: (
            <span>
              {fn.name}
              {inherited && <Tag color="blue" style={{ marginLeft: 8, fontSize: 11 }}>分组已授权</Tag>}
            </span>
          ),
        }
      }),
    })),
  })), [permCatalog, groupPermSet])

  const permCheckedSet = useMemo(() => {
    const set = new Set(groupPermSet)
    permExtra.forEach((code) => set.add(code))
    return set
  }, [groupPermSet, permExtra])

  const permCheckedKeys = useMemo(() => expandCheckedKeys(permCheckedSet, permCatalog), [permCheckedSet, permCatalog])

  const handlePermCheck = (keys) => {
    if (!canAssign) return
    const raw = Array.isArray(keys) ? keys : keys.checked
    const leaf = raw.filter((k) => permAllCodes.has(k))
    const combined = normalizeChecked(new Set([...groupPermSet, ...leaf]), permCatalog)
    const nextExtra = new Set()
    combined.forEach((code) => {
      if (!groupPermSet.has(code)) nextExtra.add(code)
    })
    setPermExtra(nextExtra)
  }

  const savePermissions = async () => {
    setPermSaving(true)
    try {
      await accountApi.updatePermissions(permAccount.id, Array.from(permExtra))
      message.success(`账号「${permAccount.username}」独立权限已保存，立即生效`)
      setPermOpen(false)
      if (permAccount.id === user?.id) {
        await refresh()
      }
    } catch (e) {
      showBizError(e, '保存独立权限失败')
    } finally {
      setPermSaving(false)
    }
  }

  const columns = [
    {
      title: '登录账号',
      dataIndex: 'username',
      width: 170,
      render: (v, r) => (
        <Space size={6}>
          <span style={{ fontWeight: 500 }}>{v}</span>
          {r.isAdmin && <Tag color="gold">超级管理员</Tag>}
          {r.id === user?.id && <Tag color="cyan">当前账号</Tag>}
        </Space>
      ),
    },
    { title: '姓名', dataIndex: 'displayName', width: 120, render: (v) => v || '-' },
    {
      title: '所属分组',
      dataIndex: 'groupName',
      width: 150,
      render: (v) => (v ? <Tag color="blue">{v}</Tag> : <Tag>未分组</Tag>),
    },
    {
      title: '状态',
      dataIndex: 'status',
      width: 110,
      render: (v, r) => {
        const protectedAccount = r.isAdmin || r.id === user?.id || !canUpdate
        return (
          <Switch
            size="small"
            checked={v === 1}
            checkedChildren="启用"
            unCheckedChildren="禁用"
            disabled={protectedAccount}
            loading={statusLoadingId === r.id}
            onChange={(checked) => handleToggleStatus(r, checked)}
          />
        )
      },
    },
    {
      title: '最后登录',
      dataIndex: 'lastLoginAt',
      width: 175,
      render: (v) => (v ? dayjs(v).format('YYYY-MM-DD HH:mm:ss') : <Text type="secondary">从未登录</Text>),
    },
    { title: '备注', dataIndex: 'remark', ellipsis: true, render: (v) => v || '-' },
    {
      title: '操作',
      key: 'actions',
      width: 300,
      fixed: 'right',
      render: (_, r) => {
        const isSelf = r.id === user?.id
        const isBuiltinAdmin = r.isAdmin
        return (
          <Space size={0} wrap>
            {canUpdate && (
              <Button type="link" size="small" icon={<EditOutlined />} onClick={() => openEdit(r)}>
                编辑
              </Button>
            )}
            {canAssign && !isBuiltinAdmin && (
              <Button type="link" size="small" icon={<SafetyCertificateOutlined />} onClick={() => openPermissions(r)}>
                独立权限
              </Button>
            )}
            {canResetPwd && (
              <Button type="link" size="small" icon={<KeyOutlined />} onClick={() => openResetPwd(r)}>
                重置密码
              </Button>
            )}
            {canDelete && (
              <Popconfirm
                title={`删除账号「${r.username}」？`}
                description="删除后该账号立即失效且不可恢复。"
                okText="删除"
                okButtonProps={{ danger: true }}
                disabled={isBuiltinAdmin || isSelf}
                onConfirm={() => handleDelete(r)}
              >
                <Button
                  type="link"
                  size="small"
                  danger
                  icon={<DeleteOutlined />}
                  disabled={isBuiltinAdmin || isSelf}
                >
                  删除
                </Button>
              </Popconfirm>
            )}
          </Space>
        )
      },
    },
  ]

  const isEditingSelfOrAdmin = editingAccount && (editingAccount.isAdmin || editingAccount.id === user?.id)

  return (
    <div style={{ padding: 16 }}>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="账号与权限说明"
        description="账号最终有效权限 = 所属分组权限 ∪ 账号独立权限。可在「独立权限」中为单个账号额外追加权限（分组已授权的权限会标记并锁定，不可在此取消）。禁用账号或重置密码后，该账号现有登录会话立即失效。"
      />

      <Card
        title="账号管理"
        extra={
          <Space wrap>
            <Input
              allowClear
              placeholder="搜索登录账号 / 姓名"
              prefix={<SearchOutlined style={{ color: '#bfbfbf' }} />}
              value={keywordInput}
              onChange={(e) => setKeywordInput(e.target.value)}
              onPressEnter={() => handleSearch(keywordInput)}
              onClear={() => handleSearch('')}
              style={{ width: 220 }}
            />
            <Button onClick={() => handleSearch(keywordInput)}>查询</Button>
            <Select
              allowClear
              placeholder="按分组筛选"
              style={{ width: 160 }}
              value={query.groupId}
              options={groups.map((g) => ({ label: g.groupName, value: g.id }))}
              onChange={(value) => setQuery((q) => ({ ...q, page: 1, groupId: value }))}
            />
            <Select
              allowClear
              placeholder="按状态筛选"
              style={{ width: 120 }}
              value={query.status}
              options={[{ label: '启用', value: 1 }, { label: '禁用', value: 0 }]}
              onChange={(value) => setQuery((q) => ({ ...q, page: 1, status: value }))}
            />
            <Button icon={<ReloadOutlined />} onClick={reload}>刷新</Button>
            {canCreate && (
              <Button type="primary" icon={<PlusOutlined />} onClick={openCreate}>新增账号</Button>
            )}
          </Space>
        }
      >
        <Table
          rowKey="id"
          size="middle"
          loading={loading}
          columns={columns}
          dataSource={accounts}
          scroll={{ x: 1080 }}
          pagination={{
            current: query.page,
            pageSize: query.pageSize,
            total,
            showSizeChanger: true,
            showTotal: (t) => `共 ${t} 个账号`,
            onChange: (page, pageSize) => setQuery((q) => ({ ...q, page, pageSize })),
          }}
        />
      </Card>

      {/* 新增/编辑账号弹窗 */}
      <Modal
        title={editingAccount ? `编辑账号：${editingAccount.username}` : '新增账号'}
        open={editOpen}
        onOk={submitAccount}
        onCancel={() => setEditOpen(false)}
        confirmLoading={accountSaving}
        okText="保存"
        cancelText="取消"
        destroyOnClose
      >
        <Form form={accountForm} layout="vertical" style={{ marginTop: 12 }} autoComplete="off">
          <Form.Item
            name="username"
            label="登录账号"
            rules={[
              { required: true, message: '请输入登录账号' },
              { pattern: /^[A-Za-z0-9_.-]{2,50}$/, message: '需为 2-50 位字母、数字、下划线、点或中划线' },
            ]}
          >
            <Input placeholder="例如：zhangsan" disabled={!!editingAccount} maxLength={50} />
          </Form.Item>
          <Form.Item name="displayName" label="姓名" rules={[{ max: 100, message: '姓名不超过 100 个字符' }]}>
            <Input placeholder="选填：真实姓名，用于操作日志与单据签署" maxLength={100} />
          </Form.Item>
          {!editingAccount && (
            <Form.Item
              name="password"
              label="初始密码"
              rules={[
                { required: true, message: '请输入初始密码' },
                { min: 6, max: 64, message: '密码长度需为 6-64 位' },
              ]}
            >
              <Input.Password placeholder="6-64 位，建议包含字母与数字" autoComplete="new-password" />
            </Form.Item>
          )}
          <Form.Item name="groupId" label="所属分组">
            <Select
              allowClear
              placeholder="不绑定分组（仅使用账号独立权限）"
              options={groups.map((g) => ({
                label: `${g.groupName}（${g.permissionCount ?? 0} 项权限）`,
                value: g.id,
              }))}
            />
          </Form.Item>
          <Form.Item
            name="status"
            label="账号状态"
            rules={[{ required: true }]}
            extra={isEditingSelfOrAdmin ? '当前账号或内置管理员不可禁用' : undefined}
          >
            <Select
              disabled={!!isEditingSelfOrAdmin}
              options={[{ label: '启用', value: 1 }, { label: '禁用', value: 0 }]}
            />
          </Form.Item>
          <Form.Item name="remark" label="备注" rules={[{ max: 500, message: '备注不超过 500 个字符' }]}>
            <Input.TextArea rows={2} placeholder="选填" maxLength={500} />
          </Form.Item>
        </Form>
      </Modal>

      {/* 重置密码弹窗 */}
      <Modal
        title={`重置密码：${pwdAccount?.username || ''}`}
        open={pwdOpen}
        onOk={submitResetPwd}
        onCancel={() => setPwdOpen(false)}
        confirmLoading={pwdSaving}
        okText="确认重置"
        cancelText="取消"
        destroyOnClose
      >
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16, marginTop: 8 }}
          message="重置后该账号所有已登录会话将立即失效，需要使用新密码重新登录。"
        />
        <Form form={pwdForm} layout="vertical" autoComplete="off">
          <Form.Item
            name="newPassword"
            label="新密码"
            rules={[
              { required: true, message: '请输入新密码' },
              { min: 6, max: 64, message: '密码长度需为 6-64 位' },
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
                },
              }),
            ]}
          >
            <Input.Password placeholder="请再次输入新密码" autoComplete="new-password" />
          </Form.Item>
        </Form>
      </Modal>

      {/* 独立权限配置弹窗 */}
      <Modal
        title={`账号独立权限：${permAccount?.username || ''}`}
        open={permOpen}
        width={760}
        onCancel={() => setPermOpen(false)}
        footer={
          <Space>
            <Button onClick={() => setPermOpen(false)}>取消</Button>
            {canAssign && (
              <Button type="primary" loading={permSaving} disabled={permLoading || !permData} onClick={savePermissions}>
                保存独立权限
              </Button>
            )}
          </Space>
        }
        destroyOnClose
      >
        {permLoading ? (
          <div style={{ padding: 60, textAlign: 'center' }}><Spin /></div>
        ) : !permData ? (
          <Empty description="暂无权限数据" style={{ padding: 24 }} />
        ) : (
          <div>
            <Alert
              type="info"
              showIcon
              style={{ marginBottom: 12, marginTop: 8 }}
              message={
                <span>
                  所属分组：{permData.groupName ? <Tag color="blue">{permData.groupName}</Tag> : <Tag>未分组</Tag>}
                  分组已授权 {permData.groupPermissions?.length || 0} 项，账号独立追加 {permExtra.size} 项，
                  最终有效权限 {(permData.groupPermissions?.length || 0) + permExtra.size} 项（同模块内的权限去重后）。
                  标记「分组已授权」的权限来自分组，不可在此取消。
                </span>
              }
            />
            <div style={{ fontSize: 12, color: '#8c8c8c', marginBottom: 8 }}>
              勾选任意功能时会自动勾选该模块的「查看」权限；权限保存后下一次请求立即生效。
            </div>
            <div style={{ maxHeight: 'calc(100vh - 400px)', minHeight: 300, overflowY: 'auto', border: '1px solid #f0f0f0', borderRadius: 6, padding: 8 }}>
              {permCatalog.length === 0 ? (
                <Empty description="权限目录加载失败或为空" image={Empty.PRESENTED_IMAGE_SIMPLE} />
              ) : (
                <Tree
                  checkable
                  selectable={false}
                  defaultExpandAll
                  treeData={permTreeData}
                  checkedKeys={permCheckedKeys}
                  onCheck={handlePermCheck}
                />
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
