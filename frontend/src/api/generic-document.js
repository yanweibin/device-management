import request from '../utils/request'

function getPrefix(ownerType) {
  return '/equipment'
}

export const genericDocumentApi = {
  list: (ownerType, ownerId, params) =>
    request.get(`${getPrefix(ownerType)}/${ownerId}/documents`, { params }),

  upload: (ownerType, ownerId, data) =>
    request.post(`${getPrefix(ownerType)}/${ownerId}/documents`, data),

  detail: (ownerType, documentId) =>
    request.get(`${getPrefix(ownerType)}/documents/${documentId}`),

  update: (ownerType, documentId, data) =>
    request.put(`${getPrefix(ownerType)}/documents/${documentId}`, data),

  delete: (ownerType, documentId, params) =>
    request.delete(`${getPrefix(ownerType)}/documents/${documentId}`, { params }),

  versions: (ownerType, documentId) =>
    request.get(`${getPrefix(ownerType)}/documents/${documentId}/versions`),

  uploadVersion: (ownerType, documentId, data) =>
    request.post(`${getPrefix(ownerType)}/documents/${documentId}/versions`, data),

  updatePermission: (ownerType, documentId, data) =>
    request.put(`${getPrefix(ownerType)}/documents/${documentId}/permission`, data),

  logs: (ownerType, documentId) =>
    request.get(`${getPrefix(ownerType)}/documents/${documentId}/logs`),

  tags: (ownerType) =>
    request.get(`${getPrefix(ownerType)}/document-tags`),

  createTag: (tagName, tagColor) =>
    request.post(`${getPrefix('EQUIPMENT')}/document-tags`, { tagName, tagColor }),

  deleteTag: (id) =>
    request.delete(`${getPrefix('EQUIPMENT')}/document-tags/${id}`),

  search: (ownerType, keyword, page = 1, pageSize = 20) =>
    request.get(`${getPrefix(ownerType)}/documents/search`, { params: { keyword, page, pageSize } }),

  logDownload: (ownerType, documentId, params) =>
    request.post(`${getPrefix(ownerType)}/documents/${documentId}/download-log`, null, { params }),

  logPreview: (ownerType, documentId, params) =>
    request.post(`${getPrefix(ownerType)}/documents/${documentId}/preview-log`, null, { params })
}
