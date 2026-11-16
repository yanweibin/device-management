import request from '../utils/request'

export const emergencyRepairApi = {
  // 编号
  getNextNo: () => request.get('/emergency-repair/next-no'),

  // 记录 CRUD
  listRecords: (params) => request.get('/emergency-repair/records', { params }),
  getRecord: (id) => request.get(`/emergency-repair/records/${id}`),
  createRecord: (data) => request.post('/emergency-repair/records', data),
  updateRecord: (id, data) => request.put(`/emergency-repair/records/${id}`, data),
  deleteRecord: (id) => request.delete(`/emergency-repair/records/${id}`),

  // 按设备查询
  getByEquipment: (equipmentId) => request.get(`/emergency-repair/by-equipment/${equipmentId}`),

  // 配件管理
  getParts: (recordId) => request.get(`/emergency-repair/records/${recordId}/parts`),
  saveParts: (recordId, data) => request.put(`/emergency-repair/records/${recordId}/parts`, data),
  deletePart: (partId) => request.delete(`/emergency-repair/parts/${partId}`),

  // 配件来源（子设备型号信息）
  getPartSources: (equipmentIds) => request.get('/emergency-repair/parts-sources', {
    params: {
      equipmentIds: Array.isArray(equipmentIds) ? equipmentIds.join(',') : equipmentIds
    }
  }),

  // 统计
  getStats: (params) => request.get('/emergency-repair/stats', { params }),

  // 验收
  saveAcceptance: (repairId, data) => request.put(`/emergency-repair/records/${repairId}/acceptance`, data, { skipGlobalError: true }),
  getAcceptance: (repairId) => request.get(`/emergency-repair/records/${repairId}/acceptance`),
}
