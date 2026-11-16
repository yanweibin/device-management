import request from '../utils/request'

export const sparePartApi = {
  list: (params) => request.get('/spare-parts', { params }),
  search: (keyword, limit = 20) => request.get('/spare-parts/search', { params: { keyword, limit } }),
  detail: (id) => request.get(`/spare-parts/${id}`),
  create: (data) => request.post('/spare-parts', data),
  update: (id, data) => request.put(`/spare-parts/${id}`, data),
  delete: (id) => request.delete(`/spare-parts/${id}`),
}
