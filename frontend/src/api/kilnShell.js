import request from '../utils/request'

// 窑筒体厚度测量台账（定期测量，一条记录 = 一次定期测厚）
export const kilnShellApi = {
  // 台账列表（分页 + 制表人/日期范围筛选）
  list: (params) => request.get('/kiln-shell-measures', { params }),
  // 记录详情（含节段与测点明细）
  detail: (id) => request.get(`/kiln-shell-measures/${id}`),
  create: (data) => request.post('/kiln-shell-measures', data),
  update: (id, data) => request.put(`/kiln-shell-measures/${id}`, data),
  delete: (id) => request.delete(`/kiln-shell-measures/${id}`),
  deleteBatch: (ids) => request.delete('/kiln-shell-measures', { data: { ids } })
}
