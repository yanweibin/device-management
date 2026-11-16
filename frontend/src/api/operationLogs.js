import request from '../utils/request'

export const operationLogApi = {
  list: (params) => request.get('/operation-logs', { params }),
}
