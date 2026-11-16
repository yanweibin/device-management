import React, { useMemo } from 'react'
import { Spin } from 'antd'
import { UNSAFE_RouteContext } from 'react-router-dom'

/**
 * 解析动态路由参数。
 *
 * @param {string} path - 实际路径，例如 /equipment/123
 * @param {string} pattern - 路由模式，例如 /equipment/:id
 * @returns {Record<string, string>} 参数键值对象
 */
function parseParams(path, pattern) {
  const patternParts = pattern.split('/').filter(Boolean)
  const pathParts = path.split('/').filter(Boolean)
  const params = {}

  if (patternParts.length !== pathParts.length) {
    return params
  }

  for (let i = 0; i < patternParts.length; i++) {
    const part = patternParts[i]
    if (part.startsWith(':')) {
      params[part.slice(1)] = pathParts[i]
    }
  }

  return params
}

/**
 * 单个 Tab 的内容渲染器。
 *
 * 使用 React.memo 包裹：当切换 Tab 时，非活跃 Tab 的 props（path、pattern、component）
 * 未发生变化，因此不会触发重渲染，显著提升菜单切换响应速度。
 *
 * 由于 Tab 工作台不再通过 <Outlet /> 渲染页面，而是直接挂载页面组件，
 * 部分页面（如详情页）内部使用 react-router-dom 的 useParams() 获取 :id。
 * 为保证这些组件正常工作，本组件通过提供自定义的 UNSAFE_RouteContext 来注入
 * 当前 Tab 对应的 params，同时让 useNavigate() 继续使用外层 BrowserRouter 的
 * 导航器，从而打开新详情页时能被 Tab 工作台捕获并新开 Tab。
 *
 * @param {Object} props
 * @param {string} props.path - 当前 Tab 的实际路径
 * @param {string} props.pattern - 注册表中对应的路由模式
 * @param {React.ComponentType} props.component - 页面组件
 */
function TabContent({ path, pattern, component: Component }) {
  const params = useMemo(() => parseParams(path, pattern), [path, pattern])

  const routeContextValue = useMemo(
    () => ({
      basename: '',
      matches: [
        {
          params,
          pathname: path,
          pathnameBase: '',
          route: { path: pattern },
        },
      ],
    }),
    [params, path, pattern]
  )

  return (
    <UNSAFE_RouteContext.Provider value={routeContextValue}>
      <React.Suspense fallback={
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 300 }}>
          <Spin />
        </div>
      }>
        <Component />
      </React.Suspense>
    </UNSAFE_RouteContext.Provider>
  )
}

export default React.memo(TabContent)
