import { AutoComplete, DatePicker, Dropdown, Button, Space, Form, Col } from 'antd'
import { HistoryOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'

/** 文本/数字字段的「最近填写」自动补全输入框 */
export const MemoryInput = ({ options = [], ...rest }) => (
  <AutoComplete
    options={options}
    filterOption={(input, option) => option.value.toLowerCase().includes(input.toLowerCase())}
    allowClear
    {...rest}
  />
)

/** 日期字段 + label 上的「最近填写」快捷下拉 */
export const DateFieldWithMemory = ({ form, name, label, options = [] }) => (
  <Col span={12}>
    <Form.Item
      name={name}
      label={
        <Space size={4}>
          {label}
          <Dropdown
            menu={{
              items: options.map(d => ({ key: d, label: d })),
              onClick: ({ key }) => form.setFieldValue(name, dayjs(key)),
            }}
            placement="bottomRight"
          >
            <Button size="small" type="text" icon={<HistoryOutlined />} title="最近填写" />
          </Dropdown>
        </Space>
      }
    >
      <DatePicker style={{ width: '100%' }} />
    </Form.Item>
  </Col>
)
