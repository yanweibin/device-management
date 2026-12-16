import React, { useEffect } from 'react'
import {
  Modal, Form, Input, Button, Space, Divider, message
} from 'antd'
import { MinusCircleOutlined, PlusCircleOutlined } from '@ant-design/icons'
import { supplierApi } from '../../api'
import { validateIdCard, checkDuplicateIdCard } from '../../utils/validators'

/**
 * 合作单位新增 / 编辑弹窗
 * Props:
 *   open     {boolean}  是否显示
 *   record   {object|null}  有值为编辑，null 为新增（传入已有完整数据，含 contacts）
 *   onClose  {function} 关闭回调
 *   onSuccess{function} 保存成功回调
 */
export default function SupplierForm({ open, record, onClose, onSuccess }) {
  const [form] = Form.useForm()

  useEffect(() => {
    if (!open) return
    if (record) {
      // 编辑模式：直接用 record 数据（SupplierDetail 传入的是完整 PartnerDTO）
      // 联系人列表允许为空：没有联系人时初始化为空数组，不强制塞一个空对象
      form.setFieldsValue({
        name: record.name,
        remark: record.remark,
        contacts: (record.contacts && record.contacts.length > 0)
          ? record.contacts
          : []
      })
    } else {
      // 新增模式：保持联系人列表为空，由用户自行点击"添加联系人"
      form.resetFields()
      form.setFieldsValue({
        contacts: []
      })
    }
  }, [open, record, form])

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields()

      // 单位名称去除首尾空格后再提交；空名称直接拦截
      const trimmedName = (values.name || '').trim()
      if (!trimmedName) {
        form.setFields([{ name: 'name', errors: ['请输入单位名称'] }])
        return
      }

      // 检查身份证号在同一表单内是否重复
      const duplicateCheck = checkDuplicateIdCard(values.contacts)
      if (duplicateCheck.hasDuplicate) {
        message.error(duplicateCheck.message)
        return
      }

      // 过滤完全空白的联系人行（姓名、电话、身份证三者都为空），
      // 避免在数据库里留下无意义记录；只要任一字段有值就保留
      const rawContacts = Array.isArray(values.contacts) ? values.contacts : []
      const cleanedContacts = rawContacts.filter((c) => {
        if (!c) return false
        const name = (c.name || '').trim()
        const phone = (c.phone || '').trim()
        const idCard = (c.idCard || '').trim()
        return name !== '' || phone !== '' || idCard !== ''
      })

      const payload = {
        name: trimmedName,
        remark: values.remark,
        contacts: cleanedContacts
      }

      if (record?.id) {
        await supplierApi.update(record.id, payload)
      } else {
        await supplierApi.create(payload)
      }
      message.success('保存成功')
      onClose()
      onSuccess()
    } catch (e) {
      if (e?.errorFields) return
      // 展示后端返回的明确提示（如单位名称重复）
      message.error(e?.message || '保存失败')
    }
  }

  return (
    <Modal
      title={record ? '编辑合作单位' : '新增合作单位'}
      open={open}
      onCancel={onClose}
      onOk={handleSubmit}
      okText="保存"
      cancelText="取消"
      width={800}
      destroyOnHidden
    >
      <Form form={form} layout="vertical" style={{ marginTop: 16 }}>
        <Form.Item
          name="name"
          label="单位名称"
          rules={[{ required: true, message: '请输入单位名称' }]}
        >
          <Input placeholder="请输入单位全称" />
        </Form.Item>

        <Divider orientation="left">联系人信息</Divider>

        <Form.List name="contacts">
          {(fields, { add, remove }) => (
            <>
              {fields.map(({ key, name, ...restField }, index) => (
                <Space key={key} style={{ display: 'flex', marginBottom: 8 }} align="baseline">
                  <Form.Item
                    {...restField}
                    name={[name, 'name']}
                    label={index === 0 ? '姓名' : ''}
                    style={{ marginBottom: 0, minWidth: 120 }}
                  >
                    <Input placeholder="联系人姓名（选填）" style={{ width: 120 }} />
                  </Form.Item>

                  <Form.Item
                    {...restField}
                    name={[name, 'phone']}
                    label={index === 0 ? '联系电话' : ''}
                    style={{ marginBottom: 0, minWidth: 150 }}
                  >
                    <Input placeholder="手机号或座机" style={{ width: 150 }} />
                  </Form.Item>

                  <Form.Item
                    {...restField}
                    name={[name, 'idCard']}
                    label={index === 0 ? '身份证号' : ''}
                    rules={[
                      {
                        validator: (_, value) => {
                          if (!value || value.trim() === '') return Promise.resolve()
                          const result = validateIdCard(value)
                          return result.valid
                            ? Promise.resolve()
                            : Promise.reject(new Error(result.message))
                        }
                      }
                    ]}
                    validateTrigger="onBlur"
                    style={{ marginBottom: 0, minWidth: 180 }}
                  >
                    <Input placeholder="18位身份证号" style={{ width: 180 }} />
                  </Form.Item>

                  {fields.length > 0 && (
                    <MinusCircleOutlined
                      onClick={() => remove(name)}
                      style={{ color: '#ff4d4f', marginTop: index === 0 ? 8 : 0, marginLeft: 8 }}
                    />
                  )}
                </Space>
              ))}

              <Form.Item style={{ marginBottom: 0 }}>
                <Button type="dashed" onClick={() => add()} block icon={<PlusCircleOutlined />}>
                  添加联系人
                </Button>
              </Form.Item>
            </>
          )}
        </Form.List>

        <Form.Item name="remark" label="备注" style={{ marginTop: 16 }}>
          <Input.TextArea rows={3} placeholder="其他说明信息" />
        </Form.Item>
      </Form>
    </Modal>
  )
}
