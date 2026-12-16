import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Card, Row, Col, Tree, Button, Tag, Modal, Form, Input, Popconfirm, Empty, Spin, message, Alert, Typography, Space
} from 'antd'
import {
  PlusOutlined, EditOutlined, DeleteOutlined, SaveOutlined, ReloadOutlined, TeamOutlined
} from '@ant-design/icons'
import { groupApi } from '../../api/auth'
import { useAuth } from '../../contexts/AuthContext'
import { normalizeChecked, expandCheckedKeys, collectCatalogCodes } from '../../utils/permissionTree'

const { Text } = Typography

function showBizError(e, fallback) {
  if (e?.response) return
  message.error(e?.message || fallback || '操作失败')
}

/**
 * 账号分组与分组权限配置页：
 * - 左侧维护账号分组（新增/编辑/删除）；
 * - 右侧以「分组 → 模块 → 功能」三级树为选中分组授权，支持模块级与功能级独立勾选。
 */
export default function GroupPermissionPage() {
  const { hasPermission, refresh } = useAuth()
  const canCreate = hasPermission('permission_management:create')
  const canUpdate = hasPermission('permission_management:update')
  const canDelete = hasPermission('permission_management:delete')
  const canAssign = hasPermission('permission_management:assign')

  const [catalog, setCatalog] = useState([])
  const [allCodes, setAllCodes] = useState(new Set())
  const [groups, setGroups] = useState([])
  const [loading, setLoading] = useState(true)
  const [selectedId, setSelectedId] = useState(null)
  const [checked, setChecked] = useState(new Set())
  const [permLoading, setPermLoading] = useState(false)
  const [saving, setSaving] = useState(false)

  const [groupModalOpen, setGroupModalOpen] = useState(false)
  const [editingGroup, setEditingGroup] = useState(null)
  const [groupSaving, setGroupSaving] = useState(false)
  const [groupForm] = Form.useForm()

  const loadChecked = useCallback(async (groupId) => {
    if (groupId == null) {
      setChecked(new Set())
      return
    }
    setPermLoading(true)
    try {
      const res = await groupApi.getPermissions(groupId)
      setChecked(new Set(res.data?.permissions || []))
    } catch (e) {
      showBizError(e, '加载分组权限失败')
    } finally {
      setPermLoading(false)
    }
  }, [])

  const selectGroup = useCallback((groupId) => {
    setSelectedId(groupId)
    loadChecked(groupId)
  }, [loadChecked])

  const loadGroups = useCallback(async (preferId) => {
    try {
      const res = await groupApi.list()
      const list = res.data || []
      setGroups(list)
      return list
    } catch (e) {
      showBizError(e, '加载分组列表失败')
      return []
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    const init = async () => {
      setLoading(true)
      try {
        const [catRes, listRes] = await Promise.all([groupApi.catalog(), groupApi.list()])
        if (cancelled) return
        const catalogGroups = catRes.data?.groups || []
        setCatalog(catalogGroups)
        setAllCodes(collectCatalogCodes(catalogGroups))
        const list = listRes.data || []
        setGroups(list)
        if (list.length > 0) {
          setSelectedId(list[0].id)
          const permRes = await groupApi.getPermissions(list[0].id)
          if (!cancelled) setChecked(new Set(permRes.data?.permissions || []))
        }
      } catch (e) {
        showBizError(e, '初始化权限配置失败')
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    init()
    return () => { cancelled = true }
  }, [])

  const selectedGroup = useMemo(
    () => groups.find((g) => g.id === selectedId) || null,
    [groups, selectedId]
  )

  const treeData = useMemo(() => catalog.map((group) => ({
    key: `group:${group.groupName}`,
    selectable: false,
    title: (
      <span style={{ fontWeight: 700, fontSize: 14 }}>
        {group.groupName}
        <Text type="secondary" style={{ fontWeight: 400, fontSize: 12, marginLeft: 8 }}>
          {(group.modules || []).length} 个模块
        </Text>
      </span>
    ),
    children: (group.modules || []).map((mod) => ({
      key: `module:${mod.moduleCode}`,
      selectable: false,
      title: (
        <span>
          <span style={{ fontWeight: 600 }}>{mod.moduleName}</span>
          <Text type="secondary" style={{ fontSize: 12, marginLeft: 8 }}>{mod.description}</Text>
        </span>
      ),
      children: (mod.functions || []).map((fn) => ({
        key: fn.code,
        title: (
          <span>
            {fn.name}
            <Text type="secondary" style={{ fontSize: 12, marginLeft: 6 }}>{fn.code}</Text>
          </span>
        ),
      })),
    })),
  })), [catalog])

  const checkedKeys = useMemo(() => expandCheckedKeys(checked, catalog), [checked, catalog])

  const handleCheck = (keys) => {
    if (!canAssign) return
    const raw = Array.isArray(keys) ? keys : keys.checked
    const leafCodes = raw.filter((k) => allCodes.has(k))
    setChecked(normalizeChecked(leafCodes, catalog))
  }

  const handleSavePermissions = async () => {
    if (!selectedId) return
    setSaving(true)
    try {
      await groupApi.updatePermissions(selectedId, Array.from(checked))
      message.success(`已保存分组「${selectedGroup?.groupName || ''}」权限，共 ${checked.size} 项，立即生效`)
      await loadGroups()
      // 若当前登录用户属于该分组，同步刷新自身权限
      await refresh()
    } catch (e) {
      showBizError(e, '保存分组权限失败')
    } finally {
      setSaving(false)
    }
  }

  const openCreateGroup = () => {
    setEditingGroup(null)
    groupForm.resetFields()
    setGroupModalOpen(true)
  }

  const openEditGroup = (group) => {
    setEditingGroup(group)
    groupForm.setFieldsValue({ groupName: group.groupName, description: group.description || '' })
    setGroupModalOpen(true)
  }

  const submitGroup = async () => {
    let values
    try {
      values = await groupForm.validateFields()
    } catch {
      return
    }
    setGroupSaving(true)
    try {
      if (editingGroup) {
        await groupApi.update(editingGroup.id, { groupName: values.groupName.trim(), description: values.description || '' })
        message.success('分组已更新')
      } else {
        const res = await groupApi.create({ groupName: values.groupName.trim(), description: values.description || '' })
        message.success('分组已创建')
        const newId = res.data?.id
        setGroupModalOpen(false)
        groupForm.resetFields()
        await loadGroups()
        if (newId != null) {
          setSelectedId(newId)
          loadChecked(newId)
        }
        return
      }
      setGroupModalOpen(false)
      groupForm.resetFields()
      await loadGroups()
    } catch (e) {
      showBizError(e, '保存分组失败')
    } finally {
      setGroupSaving(false)
    }
  }

  const handleDeleteGroup = async (group) => {
    try {
      await groupApi.remove(group.id)
      message.success(`分组「${group.groupName}」已删除`)
      const list = await loadGroups()
      if (selectedId === group.id) {
        if (list.length > 0) {
          setSelectedId(list[0].id)
          loadChecked(list[0].id)
        } else {
          setSelectedId(null)
          setChecked(new Set())
        }
      }
    } catch (e) {
      showBizError(e, '删除分组失败')
    }
  }

  if (loading) {
    return <div style={{ padding: 80, textAlign: 'center' }}><Spin size="large" /></div>
  }

  return (
    <div style={{ padding: 16 }}>
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 16 }}
        message="权限说明"
        description="权限按「分组 → 模块 → 功能」三级配置。勾选模块可一次性授予该模块全部功能；也可只勾选模块内的部分功能（如仅允许查看、不允许新增/删除）。账号最终有效权限 = 所属分组权限 ∪ 账号独立权限；权限变更后立即生效。"
      />

      <Row gutter={16}>
        <Col span={7}>
          <Card
            size="small"
            title={<span><TeamOutlined style={{ marginRight: 6 }} />账号分组（{groups.length}）</span>}
            extra={canCreate ? (
              <Button type="primary" size="small" icon={<PlusOutlined />} onClick={openCreateGroup}>新增分组</Button>
            ) : null}
            styles={{ body: { padding: 12, maxHeight: 'calc(100vh - 300px)', overflowY: 'auto' } }}
          >
            {groups.length === 0 ? (
              <Empty description="暂无账号分组" image={Empty.PRESENTED_IMAGE_SIMPLE} />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {groups.map((group) => {
                  const active = group.id === selectedId
                  return (
                    <div
                      key={group.id}
                      onClick={() => selectGroup(group.id)}
                      style={{
                        padding: '10px 12px',
                        borderRadius: 8,
                        cursor: 'pointer',
                        border: active ? '1px solid #1677ff' : '1px solid #f0f0f0',
                        background: active ? '#e6f4ff' : '#fafafa',
                        transition: 'all 0.15s'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span style={{ fontWeight: 600, color: active ? '#0958d9' : '#1a1a1a' }}>{group.groupName}</span>
                        <Space size={0}>
                          {canUpdate && (
                            <Button
                              type="text"
                              size="small"
                              icon={<EditOutlined />}
                              onClick={(e) => { e.stopPropagation(); openEditGroup(group) }}
                            />
                          )}
                          {canDelete && (
                            <Popconfirm
                              title={`删除分组「${group.groupName}」？`}
                              description="组内账号将变为未分组，账号及独立权限不受影响。"
                              onConfirm={() => handleDeleteGroup(group)}
                            >
                              <Button
                                type="text"
                                size="small"
                                danger
                                icon={<DeleteOutlined />}
                                onClick={(e) => e.stopPropagation()}
                              />
                            </Popconfirm>
                          )}
                        </Space>
                      </div>
                      {group.description && (
                        <div style={{ fontSize: 12, color: '#8c8c8c', marginTop: 2 }}>{group.description}</div>
                      )}
                      <div style={{ marginTop: 6 }}>
                        <Tag color="blue" style={{ marginInlineEnd: 6 }}>账号 {group.accountCount ?? 0}</Tag>
                        <Tag color="green">权限 {group.permissionCount ?? 0} 项</Tag>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </Card>
        </Col>

        <Col span={17}>
          <Card
            size="small"
            title={
              selectedGroup ? (
                <span>
                  <span style={{ marginRight: 8 }}>权限配置：{selectedGroup.groupName}</span>
                  <Tag color={canAssign ? 'blue' : 'default'}>已选 {checked.size} 项</Tag>
                </span>
              ) : '权限配置'
            }
            extra={
              <Space>
                <Button size="small" icon={<ReloadOutlined />} onClick={() => selectedId && loadChecked(selectedId)} disabled={!selectedId || permLoading}>
                  重新加载
                </Button>
                {canAssign && (
                  <Button
                    type="primary"
                    size="small"
                    icon={<SaveOutlined />}
                    loading={saving}
                    disabled={!selectedId}
                    onClick={handleSavePermissions}
                  >
                    保存权限
                  </Button>
                )}
              </Space>
            }
            styles={{ body: { padding: 12 } }}
          >
            {!canAssign && (
              <Alert
                type="warning"
                showIcon
                style={{ marginBottom: 12 }}
                message="当前账号只有查看分组权限的权限，没有分配权限（permission_management:assign），无法修改。"
              />
            )}
            {!selectedGroup ? (
              <Empty description="请选择左侧分组" style={{ padding: '48px 0' }} />
            ) : permLoading ? (
              <div style={{ padding: 80, textAlign: 'center' }}><Spin /></div>
            ) : (
              <div style={{ maxHeight: 'calc(100vh - 320px)', overflowY: 'auto', paddingRight: 4 }}>
                <style>{`
                  .perm-tree .ant-tree-treenode { padding-bottom: 2px; }
                  .perm-tree .ant-tree-node-content-wrapper { min-height: 26px; line-height: 26px; }
                `}</style>
                <Tree
                  className="perm-tree"
                  checkable
                  selectable={false}
                  defaultExpandAll
                  treeData={treeData}
                  checkedKeys={checkedKeys}
                  onCheck={handleCheck}
                />
              </div>
            )}
          </Card>
        </Col>
      </Row>

      <Modal
        title={editingGroup ? '编辑账号分组' : '新增账号分组'}
        open={groupModalOpen}
        onOk={submitGroup}
        onCancel={() => setGroupModalOpen(false)}
        confirmLoading={groupSaving}
        okText="保存"
        cancelText="取消"
        destroyOnClose
      >
        <Form form={groupForm} layout="vertical" style={{ marginTop: 12 }}>
          <Form.Item
            name="groupName"
            label="分组名称"
            rules={[
              { required: true, message: '请输入分组名称' },
              { max: 100, message: '分组名称不超过 100 个字符' }
            ]}
          >
            <Input placeholder="例如：设备管理员组 / 只读审计组" maxLength={100} />
          </Form.Item>
          <Form.Item
            name="description"
            label="分组说明"
            rules={[{ max: 500, message: '说明不超过 500 个字符' }]}
          >
            <Input.TextArea rows={3} placeholder="选填：描述该分组的职责与授权范围" maxLength={500} showCount />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
