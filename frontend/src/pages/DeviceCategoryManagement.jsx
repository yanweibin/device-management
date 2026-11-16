import React, { useEffect, useState, useCallback } from 'react'
import { Card, message } from 'antd'
import { deviceCategoryApi } from '../api'
import CategoryTreePanel from './CategoryTreePanel'

export default function DeviceCategoryManagement() {
  const [treeData, setTreeData] = useState([])
  const [treeLoading, setTreeLoading] = useState(false)

  const loadTree = useCallback(async () => {
    setTreeLoading(true)
    try {
      const res = await deviceCategoryApi.getTree()
      setTreeData(res.data || [])
    } catch {
      message.error('加载标准类型树失败')
    } finally {
      setTreeLoading(false)
    }
  }, [])

  useEffect(() => { loadTree() }, [loadTree])

  return (
    <Card title="标准类型管理" loading={treeLoading}>
      <CategoryTreePanel
        treeData={treeData}
        onRefresh={loadTree}
      />
    </Card>
  )
}
