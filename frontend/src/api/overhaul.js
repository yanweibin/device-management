import request from '../utils/request'

// 大检修管理接口
export const overhaulApi = {
  // 计划
  listPlans: (params) => request.get('/overhaul/plans', { params }),
  getPlan: (id) => request.get(`/overhaul/plans/${id}`),
  createPlan: (data) => request.post('/overhaul/plans', data),
  updatePlan: (id, data) => request.put(`/overhaul/plans/${id}`, data),
  deletePlan: (id) => request.delete(`/overhaul/plans/${id}`),

  // 检修项目
  listItems: (planId) => request.get(`/overhaul/plans/${planId}/items`),
  getItem: (itemId) => request.get(`/overhaul/items/${itemId}`),
  createItem: (data) => request.post('/overhaul/items', data),
  updateItem: (id, data) => request.put(`/overhaul/items/${id}`, data),
  deleteItem: (id) => request.delete(`/overhaul/items/${id}`),
  getItemsByEquipment: (equipmentId) => request.get(`/overhaul/by-equipment/${equipmentId}`),

  // 每日日报（含照片）
  saveDailyLog: (data) => request.post('/overhaul/daily-log', data),
  deleteDailyLog: (logId) => request.delete(`/overhaul/daily-log/${logId}`),
  todayLogStatus: (planId) => request.get(`/overhaul/plans/${planId}/today-log-status`),
  getDailyOverview: (planId, date) => request.get(`/overhaul/plans/${planId}/daily-overview`, { params: { date } }),
  getDailyLogsByItem: (itemId) => request.get(`/overhaul/items/${itemId}/daily-logs`),

  // 阶段流转
  updateItemPhase: (itemId, phase) => request.put(`/overhaul/items/${itemId}/phase`, { phase }),

  // 验收结论
  saveAcceptance: (itemId, acceptance) => request.put(`/overhaul/items/${itemId}/acceptance`, { acceptance }),

  // 导出日报Excel
  exportDailyReport: (planId) => request.get(`/overhaul/plans/${planId}/export-daily-report`, {
    responseType: 'blob',
  }),

  // 验收单
  exportAcceptance: (itemId, acceptanceData, mode = 'attachment') => request.post(`/overhaul/items/${itemId}/acceptance/export`, acceptanceData, { params: { mode }, responseType: 'blob' }),
  uploadAcceptancePdf: (itemId, formData) => request.post(`/overhaul/items/${itemId}/acceptance/upload`, formData, { headers: { 'Content-Type': 'multipart/form-data' } }),
  getAcceptanceAttachments: (itemId) => request.get(`/overhaul/items/${itemId}/acceptance/attachments`),
  // 独立验收单附件（acceptance_record 维度）
  uploadAcceptanceRecordPdf: (recordId, formData) => request.post(`/overhaul/acceptance-records/${recordId}/attachments`, formData, { headers: { 'Content-Type': 'multipart/form-data' } }),
  getAcceptanceRecordAttachments: (recordId) => request.get(`/overhaul/acceptance-records/${recordId}/attachments`),
  deleteAcceptanceAttachment: (attId) => request.delete(`/overhaul/acceptance/attachments/${attId}`),
  getAcceptanceList: (params) => request.get('/overhaul/acceptance-list', { params }),
  uploadSignedAcceptance: (itemId, formData) => request.post(`/overhaul/items/${itemId}/acceptance/upload-signed`, formData),

  // 已完成阶段附件（支持 PDF/Word/图片/Excel 等，单文件 ≤50MB）
  // onUploadProgress(percent: number) 用于进度条展示；大文件上传关闭默认 10s 超时
  uploadDoneFile: (itemId, formData, onUploadProgress) => request.post(`/overhaul/items/${itemId}/done/upload`, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 0,
    onUploadProgress: onUploadProgress
      ? (e) => onUploadProgress(e.total ? Math.round((e.loaded * 100) / e.total) : 0)
      : undefined,
  }),
  getDoneAttachments: (itemId) => request.get(`/overhaul/items/${itemId}/done/attachments`),
  deleteDoneAttachment: (attId) => request.delete(`/overhaul/done/attachments/${attId}`),
  downloadDoneAttachment: (attId) => `${window.location.origin}/api/overhaul/done/attachments/${attId}/download`,
  previewDoneAttachment: (attId) => `${window.location.origin}/api/overhaul/done/attachments/${attId}/download?mode=inline`,

  // 全局列表
  listAllNotices: () => request.get('/overhaul/notices/list'),
  getSparePartsOverview: () => request.get('/overhaul/spare-parts-overview'),
  listAllPermits: () => request.get('/overhaul/permits/list'),

  // 施工通知单
  saveConstructionNotice: (planId, data) => request.post(`/overhaul/plans/${planId}/construction-notice`, data),
  getConstructionNotices: (planId) => request.get(`/overhaul/plans/${planId}/construction-notice`),
  getItemConstructionNotices: (itemId) => request.get(`/overhaul/items/${itemId}/construction-notice`),
  exportConstructionNotice: (id, mode = 'attachment') => request.get(`/overhaul/construction-notice/${id}/export`, { params: { mode }, responseType: 'blob' }),
  deleteConstructionNotice: (id) => request.delete(`/overhaul/construction-notice/${id}`),

  // 备品备件
  getSpareParts: (itemId) => request.get(`/overhaul/items/${itemId}/spare-parts`),
  saveSpareParts: (itemId, data) => request.put(`/overhaul/items/${itemId}/spare-parts`, data),
  updateSparePart: (id, data) => request.put(`/overhaul/spare-parts/${id}`, data),
  deleteSparePart: (id) => request.delete(`/overhaul/spare-parts/${id}`),
  getPlanSpareParts: (planId) => request.get(`/overhaul/plans/${planId}/spare-parts`),
  exportSpareParts: (planId) => request.get(`/overhaul/plans/${planId}/export-spare-parts`, {
    responseType: 'blob',
  }),

  // 安全许可单
  createPermit: (data) => request.post('/overhaul/permits', data),
  getItemPermit: (itemId) => request.get(`/overhaul/items/${itemId}/permit`),
  updatePermit: (id, data) => request.put(`/overhaul/permits/${id}`, data),
  deletePermit: (id) => request.delete(`/overhaul/permits/${id}`),
  getNextPermitNo: () => request.get('/overhaul/permits/next-no'),
  exportPermit: (id, mode = 'attachment') => request.get(`/overhaul/permits/${id}/export`, { params: { mode }, responseType: 'blob' }),

  // 独立施工通知单（脱离检修记录）
  saveConstructionNoticeStandalone: (data) => request.post('/overhaul/construction-notice', data),
  updateConstructionNotice: (id, data) => request.put(`/overhaul/construction-notice/${id}`, data),

  // 计划/项目下拉（可选挂靠）
  getPlanOptions: () => request.get('/overhaul/plans/options'),
  getItemOptions: (planId) => request.get('/overhaul/items/options', { params: { planId } }),
  // 施工通知单下拉（许可单可选挂靠）
  getNoticeOptions: () => request.get('/overhaul/notices/options'),
  // 查询施工通知单关联的许可单（严格一对一）
  getNoticePermit: (noticeId) => request.get(`/overhaul/notices/${noticeId}/permit`),

  // 独立验收单（脱离检修记录）
  getAcceptanceRecord: (id) => request.get(`/overhaul/acceptance-records/${id}`),
  createAcceptanceRecord: (data) => request.post('/overhaul/acceptance-records', data),
  updateAcceptanceRecord: (id, data) => request.put(`/overhaul/acceptance-records/${id}`, data),
  deleteAcceptanceRecord: (id) => request.delete(`/overhaul/acceptance-records/${id}`),
  exportAcceptanceRecord: (id, mode = 'attachment') => request.post(`/overhaul/acceptance-records/${id}/export`, null, { params: { mode }, responseType: 'blob' }),
}
