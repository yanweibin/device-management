import request from '../utils/request'

// 检查项类型常量（五大风机测厚；后续可扩展窑尾烟囱测厚等）
export const INSPECTION_ITEM_TYPE = '五大风机测厚'
// 烟囱厚度检测类型
export const CHIMNEY_ITEM_TYPE = '烟囱厚度检测'
// 烟囱厚度检测的固定设备名（检测点文字里体现具体烟囱，故不单独维护烟囱字段）
export const CHIMNEY_EQUIPMENT_NAME = '窑尾烟囱和煤磨烟囱'

export const inspectionApi = {
  // 测量记录 CRUD（一条记录 = 批次 + 风机，测点为其明细 points）
  listRecords: (params) => request.get('/inspection/records', { params }),
  createRecord: (data) => request.post('/inspection/records', data),
  updateRecord: (id, data) => request.put(`/inspection/records/${id}`, data),
  deleteRecord: (id) => request.delete(`/inspection/records/${id}`),
  deleteRecords: (ids) => request.delete('/inspection/records', { data: { ids } }),

  // 标准值配置（按检查项类型区分）
  listStandards: (checkItemType) => request.get('/inspection/standards', { params: { checkItemType } }),
  equipmentNames: (checkItemType) => request.get('/inspection/equipment-names', { params: { checkItemType } }),
  createStandard: (data) => request.post('/inspection/standards', data),
  updateStandard: (id, data) => request.put(`/inspection/standards/${id}`, data),
  deleteStandard: (id) => request.delete(`/inspection/standards/${id}`),

  // 测点模板（设备 → 部位 + 位置列表）
  listTemplate: (equipmentName, checkItemType) => request.get('/inspection/templates', { params: { equipmentName, checkItemType } }),
  templateEquipmentNames: (checkItemType) => request.get('/inspection/template-equipment-names', { params: { checkItemType } }),

  // 看板（按检查项类型区分）
  dashboard: (checkItemType) => request.get('/inspection/dashboard', { params: { checkItemType } }),

  // 烟囱磨损看板：双时间段对比（时间段内取平均减薄量，差值 = B - A）
  chimneyCompare: (params) => request.get('/inspection/chimney-compare', { params }),
  // 烟囱磨损看板：逐月趋势
  chimneyTrend: (checkItemType) => request.get('/inspection/chimney-trend', { params: { checkItemType } }),

  // 导入
  importExcel: (file) => {
    const form = new FormData()
    form.append('file', file)
    return request.post('/inspection/import', form, {
      headers: { 'Content-Type': 'multipart/form-data' }
    })
  },

  // 导出（单条记录）
  exportRecord: (id) => request.get(`/inspection/records/${id}/export`, { responseType: 'blob' })
}
