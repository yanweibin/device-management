import request from '../utils/request'

/** 锅炉内部检验（独立模块）：一般每2年，停炉状态；含内部检验/水压试验 */
export const boilerInternalInspectionApi = {
  list: (boilerId) => request.get('/special-equipment/boiler-internal-inspections', { params: { boilerId } }),
  get: (id) => request.get(`/special-equipment/boiler-internal-inspections/${id}`),
  add: (boilerId, data) => request.post('/special-equipment/boiler-internal-inspections', data, { params: { boilerId } }),
  update: (id, data) => request.put(`/special-equipment/boiler-internal-inspections/${id}`, data),
  remove: (id) => request.delete(`/special-equipment/boiler-internal-inspections/${id}`),
}
