import request from '../utils/request'

// 设备接口
export const equipmentApi = {
  page: (params) => request.get('/equipment/page', { params }),
  detail: (id) => request.get(`/equipment/${id}`),
  children: (id) => request.get(`/equipment/${id}/children`),
  tree: (params) => request.get('/equipment/tree', { params }),
  ancestors: (id) => request.get(`/equipment/${id}/ancestors`),
  descendants: (id) => request.get(`/equipment/${id}/descendants`),
  path: (id) => request.get(`/equipment/${id}/path`),
  create: (data) => request.post('/equipment', data),
  update: (id, data) => request.put(`/equipment/${id}`, data),
  delete: (id) => request.delete(`/equipment/${id}`),
  // 选择子设备模态框
  availableChildren: (parentId, keyword) => request.get(`/equipment/${parentId}/available-children`, { params: { keyword } }),
  batchSetParent: (parentId, childIds) => request.post(`/equipment/${parentId}/batch-set-parent`, { childIds }),
  // 参数模板相关
  getParamTemplatesByCategory: (category) => request.get(`/equipment/param-templates/${category}`),
  compareParams: (id1, id2) => request.get('/equipment/param-compare', { params: { equipmentId1: id1, equipmentId2: id2 } }),
  getParamHistory: (equipmentId) => request.get(`/equipment/${equipmentId}/param-history`),
  getTimeline: (equipmentId, params) => request.get(`/equipment/${equipmentId}/timeline`, { params }),
  batchStatus: (equipmentIds, status) => request.post('/equipment/batch-status', { equipmentIds, status }),
}

// 车间接口
export const workshopApi = {
  list: () => request.get('/workshop/list'),
  create: (data) => request.post('/workshop', data),
  update: (id, data) => request.put(`/workshop/${id}`, data),
  delete: (id) => request.delete(`/workshop/${id}`)
}

// 合作单位接口
export const supplierApi = {
  list: () => request.get('/supplier/list'),
  get: (id) => request.get(`/supplier/${id}`),
  getContacts: (id) => request.get(`/supplier/${id}/contacts`),
  create: (data) => request.post('/supplier', data),
  update: (id, data) => request.put(`/supplier/${id}`, data),
  delete: (id) => request.delete(`/supplier/${id}`)
}

// 合同接口
export const contractApi = {
  list: (keyword) => request.get('/contract', { params: { keyword } }),
  detail: (id) => request.get(`/contract/${id}`),
  create: (data) => request.post('/contract', data),
  update: (id, data) => request.put(`/contract/${id}`, data),
  delete: (id) => request.delete(`/contract/${id}`),
  // 重命名附件
  renameAttachment: (attachmentId, newName) => request.put(`/contract/attachment/${attachmentId}/rename`, { newName })
}

// 首页统计
export const dashboardApi = {
  stats: () => request.get('/dashboard/stats')
}

// 设备图片接口
export const equipmentImageApi = {
  list: (equipmentId) => request.get(`/equipment/${equipmentId}/images`),
  save: (equipmentId, data) => request.post(`/equipment/${equipmentId}/images`, data),
  update: (imageId, data) => request.put(`/equipment/images/${imageId}`, data),
  setCover: (imageId) => request.put(`/equipment/images/${imageId}/cover`),
  delete: (imageId) => request.delete(`/equipment/images/${imageId}`)
}

// 文件上传
export const uploadApi = {
  upload: (file, onProgress) => {
    const form = new FormData()
    form.append('file', file)
    return request.post('/upload', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: onProgress
    })
  }
}

// 通用文档接口
export const genericDocumentApi = {
  list: (ownerId, params) => request.get(`/equipment/${ownerId}/documents`, { params }),
  upload: (ownerId, data) => request.post(`/equipment/${ownerId}/documents`, data),
  detail: (documentId) => request.get(`/equipment/documents/${documentId}`),
  update: (documentId, data) => request.put(`/equipment/documents/${documentId}`, data),
  delete: (documentId, params) => request.delete(`/equipment/documents/${documentId}`, { params }),
  versions: (documentId) => request.get(`/equipment/documents/${documentId}/versions`),
  uploadVersion: (documentId, data) => request.post(`/equipment/documents/${documentId}/versions`, data),
  updatePermission: (documentId, data) => request.put(`/equipment/documents/${documentId}/permission`, data),
  logs: (documentId) => request.get(`/equipment/documents/${documentId}/logs`),
  tags: () => request.get('/equipment/document-tags'),
  search: (keyword, page = 1, pageSize = 20) =>
    request.get('/equipment/documents/search', { params: { keyword, page, pageSize } }),
  logDownload: (documentId, params) => request.post(`/equipment/documents/${documentId}/download-log`, null, { params }),
  logPreview: (documentId, params) => request.post(`/equipment/documents/${documentId}/preview-log`, null, { params })
}

// 字段选项管理接口
// 参数模板接口
export const paramTemplateApi = {
  page: (params) => request.get('/param-templates/page', { params }),
  getByCategory: (category) => request.get('/param-templates/by-category', { params: { category } }),
  getCategories: () => request.get('/param-templates/categories'),
  getGroups: () => request.get('/param-templates/groups'),
  create: (data) => request.post('/param-templates', data),
  update: (id, data) => request.put(`/param-templates/${id}`, data),
  delete: (id, force = false) => request.delete(`/param-templates/${id}`, { params: { force } }),
  deleteByGroup: (standardCategoryCode, paramGroup) => request.delete('/param-templates/by-group', { params: { standardCategoryCode, paramGroup } }),
  getRefCount: (id) => request.get(`/param-templates/${id}/ref-count`),
  batchCreate: (category, templates) => request.post('/param-templates/batch', templates, { params: { category } }),
  downloadTemplate: () => request.get('/param-templates/import-template', { responseType: 'blob' }),
  importExcel: (file) => {
    const form = new FormData()
    form.append('file', file)
    return request.post('/param-templates/import', form, {
      headers: { 'Content-Type': 'multipart/form-data' }
    })
  }
}

// 大检修接口
export const overhaulApi = {
  listPlans: (params) => request.get('/overhaul/plans', { params }),
}

export const fieldOptionApi = {
  // 获取所有模块
  getModules: () => request.get('/field-options/modules'),
  // 获取模块下的所有字段
  getFieldsByModule: (moduleCode) => request.get(`/field-options/modules/${moduleCode}/fields`),
  // 获取字段的所有选项值
  getOptionsByField: (fieldCode) => request.get(`/field-options/fields/${fieldCode}/options`),
  // 获取字段选项（含引用计数）
  getOptionsWithRefCount: (fieldCode) => request.get(`/field-options/fields/${fieldCode}/options/with-ref`),
  // 通用查询接口
  getOptions: (module, field) => request.get('/field-options', { params: { module, field } }),
  // 批量获取多个字段的选项值
  getOptionsBatch: (fieldCodes) => request.post('/field-options/batch', fieldCodes),
  // 新增选项值
  addOption: (fieldCode, data) => request.post(`/field-options/fields/${fieldCode}/options`, data),
  // 更新选项值
  updateOption: (id, data) => request.put(`/field-options/options/${id}`, data),
  // 删除选项值
  deleteOption: (id, force = false) => request.delete(`/field-options/options/${id}`, { params: { force } }),
  // 快捷新增选项
  quickAddOption: (fieldCode, label) => request.post(`/field-options/fields/${fieldCode}/quick-add`, null, { params: { label } }),
  // 获取字段选项树（级联选择）
  getOptionTree: (fieldCode) => request.get(`/field-options/fields/${fieldCode}/tree`)
}

// 标准类型接口
export const deviceCategoryApi = {
  getTree: () => request.get('/device-category/tree'),
  addCategory: (data) => request.post('/device-category/category', data),
  updateCategory: (id, data) => request.put(`/device-category/category/${id}`, data),
  deleteCategory: (id) => request.delete(`/device-category/category/${id}`)
}

// 设备定检周期配置接口（设备类别 → 定检周期）
export const inspectionCycleConfigApi = {
  list: () => request.get('/inspection-cycle-config'),
  save: (data) => request.post('/inspection-cycle-config', data),
  delete: (id) => request.delete(`/inspection-cycle-config/${id}`)
}

// 通用设备库接口
export const genericEquipmentApi = {
  page: (params) => request.get('/generic-equipment', { params }),
  detail: (id) => request.get(`/generic-equipment/${id}`),
  tree: () => request.get('/generic-equipment/tree'),
  create: (data) => request.post('/generic-equipment', data),
  update: (id, data) => request.put(`/generic-equipment/${id}`, data),
  delete: (id) => request.delete(`/generic-equipment/${id}`),
  syncPreview: (id) => request.get(`/generic-equipment/${id}/sync-preview`),
  syncExecute: (id, equipmentIds) => request.post(`/generic-equipment/${id}/sync-execute`, { equipmentIds }),
  // Phase 4: Excel 导入导出
  exportExcel: () => request.get('/generic-equipment/export', { responseType: 'blob' }),
  downloadTemplate: () => request.get('/generic-equipment/import-template', { responseType: 'blob' }),
  previewImport: (file) => {
    const form = new FormData()
    form.append('file', file)
    return request.post('/generic-equipment/import/preview', form, {
      headers: { 'Content-Type': 'multipart/form-data' }
    })
  },
  executeImport: (rows) => request.post('/generic-equipment/import/execute', rows),
  // Phase 4: 智能推荐
  recommend: (category, limit = 5) =>
    request.get('/generic-equipment/recommend', { params: { category, limit } }),
  // Phase 4: 冗余检测
  duplicates: (threshold = 0.8) =>
    request.get('/generic-equipment/duplicates', { params: { threshold } }),
  // Phase 4: 参数版本历史
  paramHistory: (id) => request.get(`/generic-equipment/${id}/param-history`),
}

// 设备引用关系接口
export const equipmentReferenceApi = {
  batchCreate: (data) => request.post('/equipment-references/batch-create', data),
  getByGeneric: (id) => request.get(`/equipment-references/by-generic/${id}`),
  getByEquipment: (id) => request.get(`/equipment-references/by-equipment/${id}`),
  updateRemark: (id, remark) => request.put(`/equipment-references/${id}/remark`, { remark }),
  remove: (id) => request.delete(`/equipment-references/${id}`),
}
