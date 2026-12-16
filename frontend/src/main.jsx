import React from 'react'
import ReactDOM from 'react-dom/client'
import { ConfigProvider, App } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import dayjs from 'dayjs'
import isBetween from 'dayjs/plugin/isBetween'
import customParseFormat from 'dayjs/plugin/customParseFormat'
import AppRoot from './App'
import { AuthProvider } from './contexts/AuthContext'
import { FieldOptionProvider } from './contexts/FieldOptionContext'
import 'antd/dist/reset.css'
import './index.css'

dayjs.extend(isBetween)
dayjs.extend(customParseFormat)

ReactDOM.createRoot(document.getElementById('root')).render(
  <ConfigProvider locale={zhCN} theme={{
    token: {
      colorPrimary: '#1677ff',
      borderRadius: 6,
    }
  }}>
    <App>
      <AuthProvider>
        <FieldOptionProvider>
          <AppRoot />
        </FieldOptionProvider>
      </AuthProvider>
    </App>
  </ConfigProvider>
)
