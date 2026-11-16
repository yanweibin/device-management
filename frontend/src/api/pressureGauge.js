import request from '../utils/request'

// 压力表台账接口
export const pressureGaugeApi = {
  // 列表（含所属储气罐名称，支持 keyword / status 过滤）
  list: (params) => request.get('/special-equipment/pressure-gauges', { params }),

  // 详情
  detail: (id) => request.get(`/special-equipment/pressure-gauges/${id}`),

  // 新增
  create: (data) => request.post('/special-equipment/pressure-gauges', data),

  // 更新
  update: (id, data) => request.put(`/special-equipment/pressure-gauges/${id}`, data),

  // 删除
  remove: (id) => request.delete(`/special-equipment/pressure-gauges/${id}`),

  // 常用制造单位（历史去重）
  commonManufacturers: (limit) => request.get('/special-equipment/pressure-gauges/common-manufacturers', { params: { limit } }),

  // 常用本次校验日期（历史去重）
  commonCalibrationDates: (limit) => request.get('/special-equipment/pressure-gauges/common-calibration-dates', { params: { limit } }),

  // 表单各字段常用值（历史去重）
  commonValues: () => request.get('/special-equipment/pressure-gauges/common-values'),

  // Excel 导入
  downloadTemplate: () => request.get('/special-equipment/pressure-gauges/import-template', { responseType: 'blob' }),
  previewImport: (file) => {
    const form = new FormData()
    form.append('file', file)
    return request.post('/special-equipment/pressure-gauges/import/preview', form, {
      headers: { 'Content-Type': 'multipart/form-data' }
    })
  },
  executeImport: (rows) => request.post('/special-equipment/pressure-gauges/import/execute', rows),
}
