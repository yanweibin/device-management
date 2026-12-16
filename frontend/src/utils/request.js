import axios from 'axios'

export const AUTH_TOKEN_KEY = 'auth_token'

const request = axios.create({
  baseURL: '/api',
  timeout: 30000
})

request.interceptors.request.use(config => {
  const token = localStorage.getItem(AUTH_TOKEN_KEY)
  if (token) {
    config.headers = config.headers || {}
    config.headers['Authorization'] = `Bearer ${token}`
  }
  return config
})

function clearClientAuth() {
  localStorage.removeItem(AUTH_TOKEN_KEY)
  sessionStorage.removeItem('currentUser')
  sessionStorage.removeItem('tab_workbench_state')
}

function redirectToLogin(reason) {
  if (window.location.pathname.startsWith('/login')) return
  const suffix = reason ? `?reason=${reason}` : ''
  window.location.replace(`/login${suffix}`)
}

request.interceptors.response.use(
  res => {
    // blob 类型响应直接返回原始 response，不做 Result 包装解析
    if (res.config.responseType === 'blob') {
      return res.data
    }
    const data = res.data
    if (data.code !== 200) {
      // 业务错误交由调用方自行处理，避免与调用方的 message 弹窗重复
      return Promise.reject(data)
    }
    return data
  },
  err => {
    const status = err.response?.status
    const raw = err.response?.data
    const body = raw && typeof raw === 'object' && !(raw instanceof Blob) ? raw : null
    const url = err.config?.url || ''
    const isLoginApi = url.includes('/auth/login')

    // 登录失效（401）或账号被禁用（40301）：清理登录态并回到登录页
    if ((status === 401 || body?.code === 40301) && !isLoginApi) {
      clearClientAuth()
      if (body?.code === 40301) {
        import('antd').then(({ message }) => message.error(body.message || '账号已被禁用，请联系管理员'))
        redirectToLogin('disabled')
      } else {
        redirectToLogin('expired')
      }
      return Promise.reject(err)
    }

    // HTTP / 网络错误全局兜底提示
    // 若调用方自行处理了错误，请在请求 config 中设置 skipGlobalError: true 避免重复提示
    if (!err.config?.skipGlobalError && !isLoginApi) {
      const msg = body?.message || (
        status === 401 ? '登录已过期，请重新登录' :
        status === 403 ? '没有访问权限' :
        status === 404 ? '请求的资源不存在' :
        status >= 500 ? '服务器内部错误，请稍后重试' :
        err.code === 'ECONNABORTED' ? '请求超时，请检查网络' :
        !err.response ? '网络异常，请检查连接' :
        null
      )

      if (msg) {
        // 动态 import 避免与 antd 循环依赖
        import('antd').then(({ message }) => message.error(msg))
      }
    }

    return Promise.reject(err)
  }
)

export default request
