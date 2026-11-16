import request from '../utils/request'

export const archiveFolderApi = {
  /** 获取所有归档文件夹 */
  list: () => request.get('/archive-folder'),

  /** 创建归档文件夹 */
  create: (name, parentId) => request.post('/archive-folder', { name, parentId }),

  /** 重命名归档文件夹 */
  rename: (id, name) => request.put(`/archive-folder/${id}`, { name }),

  /** 删除归档文件夹 */
  delete: (id) => request.delete(`/archive-folder/${id}`),
}

export const equipmentArchiveApi = {
  moveToFolder: (equipmentId, folderId) =>
    request.put(`/equipment/${equipmentId}/archive-folder`, { archiveFolderId: folderId }),

  /** 批量移动设备到归档文件夹 */
  batchMoveToFolder: (equipmentIds, folderId) =>
    request.post('/equipment/batch-move-to-folder', { equipmentIds, archiveFolderId: folderId }),
}
