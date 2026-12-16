import request from '../utils/request'

// 登录认证
export const authApi = {
  login: (data) => request.post('/auth/login', data, { skipGlobalError: true }),
  logout: () => request.post('/auth/logout', null, { skipGlobalError: true }),
  me: () => request.get('/auth/me', { skipGlobalError: true }),
  changePassword: (data) => request.put('/auth/password', data),
}

// 账号管理（管理员）
export const accountApi = {
  page: (params) => request.get('/system/accounts', { params }),
  create: (data) => request.post('/system/accounts', data),
  update: (id, data) => request.put(`/system/accounts/${id}`, data),
  remove: (id) => request.delete(`/system/accounts/${id}`),
  updateStatus: (id, status) => request.put(`/system/accounts/${id}/status`, { status }),
  resetPassword: (id, newPassword) => request.put(`/system/accounts/${id}/password`, { newPassword }),
  getPermissions: (id) => request.get(`/system/accounts/${id}/permissions`),
  updatePermissions: (id, permissions) => request.put(`/system/accounts/${id}/permissions`, { permissions }),
  groups: () => request.get('/system/groups'),
}

// 账号分组与权限分配（管理员）
export const groupApi = {
  list: () => request.get('/system/groups'),
  create: (data) => request.post('/system/groups', data),
  update: (id, data) => request.put(`/system/groups/${id}`, data),
  remove: (id) => request.delete(`/system/groups/${id}`),
  getPermissions: (id) => request.get(`/system/groups/${id}/permissions`),
  updatePermissions: (id, permissions) => request.put(`/system/groups/${id}/permissions`, { permissions }),
  catalog: () => request.get('/system/permissions/catalog'),
}
