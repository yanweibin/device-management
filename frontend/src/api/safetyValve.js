import request from '../utils/request'

// 安全阀台账接口
export const safetyValveApi = {
  // 列表（含所属储气罐名称，支持 keyword / status 过滤）
  list: (params) => request.get('/special-equipment/safety-valves', { params }),

  // 详情
  detail: (id) => request.get(`/special-equipment/safety-valves/${id}`),

  // 新增
  create: (data) => request.post('/special-equipment/safety-valves', data),

  // 更新
  update: (id, data) => request.put(`/special-equipment/safety-valves/${id}`, data),

  // 删除
  remove: (id) => request.delete(`/special-equipment/safety-valves/${id}`),

  // 常用制造单位（历史去重）
  commonManufacturers: (limit) => request.get('/special-equipment/safety-valves/common-manufacturers', { params: { limit } }),

  // 常用本次校验日期（历史去重）
  commonCalibrationDates: (limit) => request.get('/special-equipment/safety-valves/common-calibration-dates', { params: { limit } }),

  // 表单各字段常用值（历史去重）
  commonValues: () => request.get('/special-equipment/safety-valves/common-values'),

  // Excel 导入
  downloadTemplate: () => request.get('/special-equipment/safety-valves/import-template', { responseType: 'blob' }),
  previewImport: (file) => {
    const form = new FormData()
    form.append('file', file)
    return request.post('/special-equipment/safety-valves/import/preview', form, {
      headers: { 'Content-Type': 'multipart/form-data' }
    })
  },
  executeImport: (rows) => request.post('/special-equipment/safety-valves/import/execute', rows),
}
