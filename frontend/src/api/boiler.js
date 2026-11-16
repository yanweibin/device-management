import request from '../utils/request'

export const boilerApi = {
  // 锅炉台账
  list: (params) => request.get('/special-equipment/boilers', { params }),
  get: (id) => request.get(`/special-equipment/boilers/${id}`),
  create: (data) => request.post('/special-equipment/boilers', data),
  update: (id, data) => request.put(`/special-equipment/boilers/${id}`, data),
  remove: (id) => request.delete(`/special-equipment/boilers/${id}`),

  // 定期检验记录
  addRecord: (boilerId, data) => request.post(`/special-equipment/boilers/${boilerId}/records`, data),
  updateRecord: (recordId, data) => request.put(`/special-equipment/boilers/records/${recordId}`, data),
  removeRecord: (recordId) => request.delete(`/special-equipment/boilers/records/${recordId}`),
}
