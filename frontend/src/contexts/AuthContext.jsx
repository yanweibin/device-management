import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { authApi } from '../api/auth'

export const TOKEN_KEY = 'auth_token'
const AuthContext = createContext(null)

/**
 * 登录态与权限上下文。
 * - token 持久化在 localStorage，刷新页面后通过 /auth/me 重新拉取用户与权限；
 * - hasPermission 支持单个权限码或权限码数组（任一满足）；
 * - 超级管理员（isAdmin）默认拥有全部权限。
 */
export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) || '')
  const [user, setUser] = useState(null)
  const [permissions, setPermissions] = useState([])
  const [loading, setLoading] = useState(!!localStorage.getItem(TOKEN_KEY))

  const applyAuth = useCallback((newToken, authUser, perms) => {
    if (newToken) {
      localStorage.setItem(TOKEN_KEY, newToken)
    }
    setToken(newToken || '')
    setUser(authUser || null)
    setPermissions(Array.isArray(perms) ? perms : [])
    if (authUser) {
      sessionStorage.setItem('currentUser', authUser.operatorName || authUser.username || '')
    }
  }, [])

  const clearAuth = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY)
    sessionStorage.removeItem('currentUser')
    sessionStorage.removeItem('tab_workbench_state')
    setToken('')
    setUser(null)
    setPermissions([])
  }, [])

  // 首次加载：若本地已有 token，则向服务端校验并拉取最新权限
  useEffect(() => {
    let cancelled = false
    const boot = async () => {
      const savedToken = localStorage.getItem(TOKEN_KEY)
      if (!savedToken) {
        setLoading(false)
        return
      }
      try {
        const res = await authApi.me()
        if (!cancelled) {
          applyAuth(savedToken, res.data.user, res.data.permissions)
        }
      } catch (e) {
        if (!cancelled) clearAuth()
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    boot()
    return () => {
      cancelled = true
    }
  }, [applyAuth, clearAuth])

  // 多标签页同步：其他标签页退出登录后，本页同步失效
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key === TOKEN_KEY && !e.newValue) {
        setToken('')
        setUser(null)
        setPermissions([])
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const login = useCallback(async (username, password) => {
    const res = await authApi.login({ username, password })
    applyAuth(res.data.token, res.data.user, res.data.permissions)
    return res.data
  }, [applyAuth])

  const logout = useCallback(async () => {
    try {
      await authApi.logout()
    } catch (e) {
      // 忽略登出接口异常，本地登录态必须清理
    }
    clearAuth()
  }, [clearAuth])

  /** 重新拉取当前用户与权限（权限被管理员调整后可手动刷新） */
  const refresh = useCallback(async () => {
    try {
      const res = await authApi.me()
      const savedToken = localStorage.getItem(TOKEN_KEY) || token
      applyAuth(savedToken, res.data.user, res.data.permissions)
      return res.data
    } catch (e) {
      clearAuth()
      return null
    }
  }, [applyAuth, clearAuth, token])

  const hasPermission = useCallback((code) => {
    if (!user) return false
    if (user.isAdmin) return true
    if (Array.isArray(code)) return code.some((c) => permissions.includes(c))
    if (!code) return true
    return permissions.includes(code)
  }, [user, permissions])

  const value = useMemo(() => ({
    token,
    user,
    permissions,
    loading,
    isAuthenticated: !!user,
    login,
    logout,
    refresh,
    clearAuth,
    hasPermission,
  }), [token, user, permissions, loading, login, logout, refresh, clearAuth, hasPermission])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}

export default AuthContext
