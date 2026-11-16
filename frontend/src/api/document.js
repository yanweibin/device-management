import request from '../utils/request'

/**
 * 设备技术文档 API
 */
export const documentApi = {
  // 查询设备文档列表（分页）
  list: (equipmentId, params) =>
    request.get(`/equipment/${equipmentId}/documents`, { params }),

  // 保存文档记录（先调用 uploadApi.upload 上传文件获取 url）
  save: (equipmentId, data) =>
    request.post(`/equipment/${equipmentId}/documents`, data),

  // 获取文档详情
  detail: (documentId) =>
    request.get(`/equipment/documents/${documentId}`),

  // 更新文档信息（重命名/备注/标签/排序）
  update: (documentId, data) =>
    request.put(`/equipment/documents/${documentId}`, data),

  // 软删除文档
  delete: (documentId, operator = 'system') =>
    request.delete(`/equipment/documents/${documentId}`, { params: { operator } }),

  // 获取版本历史
  versions: (documentId) =>
    request.get(`/equipment/documents/${documentId}/versions`),

  // 上传新版本
  uploadVersion: (documentId, data) =>
    request.post(`/equipment/documents/${documentId}/versions`, data),

  // 修改文档权限
  updatePermission: (documentId, permission, operator = 'system') =>
    request.put(`/equipment/documents/${documentId}/permission`, { permission, operator }),

  // 获取操作日志
  logs: (documentId) =>
    request.get(`/equipment/documents/${documentId}/logs`),

  // 记录下载
  logDownload: (documentId, operator = 'system') =>
    request.post(`/equipment/documents/${documentId}/download-log`, null, { params: { operator } }),

  // 记录预览
  logPreview: (documentId, operator = 'system') =>
    request.post(`/equipment/documents/${documentId}/preview-log`, null, { params: { operator } }),

  // 获取所有分类标签
  tags: () =>
    request.get('/equipment/document-tags'),

  // 创建分类标签
  createTag: (tagName, tagColor) =>
    request.post('/equipment/document-tags', { tagName, tagColor }),

  // 删除分类标签
  deleteTag: (id) =>
    request.delete(`/equipment/document-tags/${id}`),

  // 全文搜索
  search: (keyword, page = 1, pageSize = 20) =>
    request.get('/equipment/documents/search', { params: { keyword, page, pageSize } })
}
