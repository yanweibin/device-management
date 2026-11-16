import request from '../utils/request'

// 储气罐管理（特种设备管理）接口
export const airTankApi = {
  // 列表（台账 + 附件一体返回）
  list: () => request.get('/special-equipment/air-tanks'),

  // 台账详情（含附件）
  detail: (id) => request.get(`/special-equipment/air-tanks/${id}`),

  // 新增台账
  create: (data) => request.post('/special-equipment/air-tanks', data),

  // 更新台账
  update: (id, data) => request.put(`/special-equipment/air-tanks/${id}`, data),

  // 删除台账（级联删除附件）
  remove: (id) => request.delete(`/special-equipment/air-tanks/${id}`),

  // 绑定安全阀/压力表到储气罐
  bindValves: (tankId, valveIds) => request.post(`/special-equipment/air-tanks/${tankId}/bind-valves`, valveIds),
  bindGauges: (tankId, gaugeIds) => request.post(`/special-equipment/air-tanks/${tankId}/bind-gauges`, gaugeIds),

  // 解除绑定
  unbindValve: (tankId, valveId) => request.delete(`/special-equipment/air-tanks/${tankId}/valves/${valveId}`),
  unbindGauge: (tankId, gaugeId) => request.delete(`/special-equipment/air-tanks/${tankId}/gauges/${gaugeId}`),

  // 从预设数据一键导入
  importPreset: () => request.post('/special-equipment/air-tanks/preset/import'),

  // 常用制造单位（历史去重）
  commonManufacturers: (limit) => request.get('/special-equipment/air-tanks/common-manufacturers', { params: { limit } }),

  // 常用上次定期检验日期（历史去重）
  commonInspectionDates: (limit) => request.get('/special-equipment/air-tanks/common-inspection-dates', { params: { limit } }),

  // 表单各字段常用值（历史去重）
  commonValues: () => request.get('/special-equipment/air-tanks/common-values'),

  // Excel 导入
  downloadTemplate: () => request.get('/special-equipment/air-tanks/import-template', { responseType: 'blob' }),
  previewImport: (file) => {
    const form = new FormData()
    form.append('file', file)
    return request.post('/special-equipment/air-tanks/import/preview', form, {
      headers: { 'Content-Type': 'multipart/form-data' }
    })
  },
  executeImport: (rows) => request.post('/special-equipment/air-tanks/import/execute', rows),
}
