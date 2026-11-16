import axios from 'axios'

const request = axios.create({
  baseURL: '/api',
  timeout: 10000
})

request.interceptors.request.use(config => {
  const username = sessionStorage.getItem('currentUser')
  if (username) {
    config.headers['X-Username'] = username
  }
  return config
})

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
    // HTTP / 网络错误全局兜底提示
    // 若调用方自行处理了错误，请在请求 config 中设置 skipGlobalError: true 避免重复提示
    if (!err.config?.skipGlobalError) {
      const msg =
        err.response?.status === 401 ? '登录已过期，请重新登录' :
        err.response?.status === 403 ? '没有访问权限' :
        err.response?.status === 404 ? '请求的资源不存在' :
        err.response?.status >= 500 ? '服务器内部错误，请稍后重试' :
        err.code === 'ECONNABORTED' ? '请求超时，请检查网络' :
        !err.response ? '网络异常，请检查连接' :
        null

      if (msg) {
        // 动态 import 避免与 antd 循环依赖
        import('antd').then(({ message }) => message.error(msg))
      }
    }

    return Promise.reject(err)
  }
)

export default request
