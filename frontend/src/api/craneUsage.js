import request from '../utils/request'

// 吊车使用记录接口
export const craneUsageApi = {
  // 分组树（年 -> 月 -> 日 -> 车牌 四级嵌套）
  grouped: (params) => request.get('/crane-usage/grouped', { params }),

  // 记录详情（含 sessions 明细）
  getRecord: (id) => request.get(`/crane-usage/records/${id}`),

  // 新增记录（表头 + sessions 一起提交）
  createRecord: (data) => request.post('/crane-usage/records', data),

  // 更新记录（整体覆盖：含 sessions 先删后插）
  updateRecord: (id, data) => request.put(`/crane-usage/records/${id}`, data),

  // 删除记录
  deleteRecord: (id) => request.delete(`/crane-usage/records/${id}`),

  // 结算时段明细（独立查询，详情接口已包含）
  getSettlementPeriods: (id) => request.get(`/crane-usage/records/${id}/settlement-periods`),

  // 批量查询结算时段
  getSettlementPeriodsBatch: (recordIds) => request.post('/crane-usage/settlement-periods/batch', recordIds),

  // 常用车牌（历史去重）
  commonLicenses: (params) => request.get('/crane-usage/common-licenses', { params }),

  // 导出Excel（返回下载URL字符串）
  exportRecord: (id) => `/api/crane-usage/records/${id}/export`,

  // 批量导出全部记录（按年份/月份筛选，返回下载URL字符串）
  exportAllRecords: (params) => {
    const query = params ? '?' + new URLSearchParams(
      Object.fromEntries(Object.entries(params).filter(([_, v]) => v != null && v !== ''))
    ).toString() : ''
    return `/api/crane-usage/records/export${query}`
  },

  // 从照片水印中 OCR 提取时间
  extractTime: (photoUrl) => request.post('/crane-usage/extract-time', { photoUrl }),
}
