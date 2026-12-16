import request from '../utils/request'

// 锅炉管理（特种设备管理，单页台账 + 检验记录）接口
const BASE = '/special-equipment/boilers'

export const boilerApi = {
  list: (params) => request.get(BASE, { params }),
  detail: (id) => request.get(`${BASE}/${id}`),
  create: (data) => request.post(BASE, data),
  update: (id, data) => request.put(`${BASE}/${id}`, data),
  remove: (id) => request.delete(`${BASE}/${id}`),

  // 检验记录子表
  createInspection: (boilerId, data) => request.post(`${BASE}/${boilerId}/inspections`, data),
  updateInspection: (id, data) => request.put(`${BASE}/inspections/${id}`, data),
  removeInspection: (id) => request.delete(`${BASE}/inspections/${id}`),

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
