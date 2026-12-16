import request from '../utils/request'

// 叉车管理（特种设备管理）接口
const BASE = '/special-equipment/forklifts'

export const forkliftApi = {
  // 列表（支持关键词 / 使用状态筛选）
  list: (params) => request.get(BASE, { params }),

  // 详情
  detail: (id) => request.get(`${BASE}/${id}`),

  // 新增 / 更新 / 删除
  create: (data) => request.post(BASE, data),
  update: (id, data) => request.put(`${BASE}/${id}`, data),
  remove: (id) => request.delete(`${BASE}/${id}`),

  // 历史填写记忆
  commonManufacturers: (limit) => request.get(`${BASE}/common-manufacturers`, { params: { limit } }),
  commonInspectionDates: (limit) => request.get(`${BASE}/common-inspection-dates`, { params: { limit } }),
  commonValues: () => request.get(`${BASE}/common-values`),

  // Excel 导入
  downloadTemplate: () => request.get(`${BASE}/import-template`, { responseType: 'blob' }),
  previewImport: (file) => {
    const form = new FormData()
    form.append('file', file)
    return request.post(`${BASE}/import/preview`, form, {
      headers: { 'Content-Type': 'multipart/form-data' }
    })
  },
  executeImport: (rows) => request.post(`${BASE}/import/execute`, rows),
}
