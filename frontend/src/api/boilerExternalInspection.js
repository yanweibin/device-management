import request from '../utils/request'

/** 锅炉外部检验（独立模块）：每年1次，运行状态下 */
export const boilerExternalInspectionApi = {
  list: (boilerId) => request.get('/special-equipment/boiler-external-inspections', { params: { boilerId } }),
  get: (id) => request.get(`/special-equipment/boiler-external-inspections/${id}`),
  add: (boilerId, data) => request.post('/special-equipment/boiler-external-inspections', data, { params: { boilerId } }),
  update: (id, data) => request.put(`/special-equipment/boiler-external-inspections/${id}`, data),
  remove: (id) => request.delete(`/special-equipment/boiler-external-inspections/${id}`),
}
