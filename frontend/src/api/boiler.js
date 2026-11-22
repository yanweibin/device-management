import request from '../utils/request'

export const boilerApi = {
  // 锅炉台账
  list: (params) => request.get('/special-equipment/boilers', { params }),
  get: (id) => request.get(`/special-equipment/boilers/${id}`),
  create: (data) => request.post('/special-equipment/boilers', data),
  update: (id, data) => request.put(`/special-equipment/boilers/${id}`, data),
  remove: (id) => request.delete(`/special-equipment/boilers/${id}`),
}
