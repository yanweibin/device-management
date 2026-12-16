/** 权限目录树辅助函数 */

/** 展平目录中所有可授权的功能权限编码 */
export function collectCatalogCodes(catalogGroups) {
  const set = new Set()
  ;(catalogGroups || []).forEach((group) => {
    ;(group.modules || []).forEach((mod) => {
      ;(mod.functions || []).forEach((fn) => set.add(fn.code))
    })
  })
  return set
}

/**
 * 归一化勾选的权限编码：
 * - 丢弃不在目录中的编码；
 * - 若某模块勾选了任意功能，则自动补上该模块的「查看（view）」权限，保证页面可进入。
 */
export function normalizeChecked(codes, catalogGroups) {
  const allCodes = collectCatalogCodes(catalogGroups)
  const set = new Set()
  ;(codes || []).forEach((code) => {
    if (allCodes.has(code)) set.add(code)
  })
  ;(catalogGroups || []).forEach((group) => {
    ;(group.modules || []).forEach((mod) => {
      const moduleCodes = (mod.functions || []).map((f) => f.code)
      const viewCode = `${mod.moduleCode}:view`
      if (!moduleCodes.includes(viewCode)) return
      if (moduleCodes.some((code) => set.has(code))) {
        set.add(viewCode)
      }
    })
  })
  return set
}

/**
 * 把已选功能权限编码扩展为 AntD Tree 受控 checkedKeys：
 * 全选模块时附带模块节点 key，全选分组时附带分组节点 key。
 */
export function expandCheckedKeys(checkedSet, catalogGroups) {
  const keys = []
  ;(catalogGroups || []).forEach((group) => {
    const modules = group.modules || []
    let groupAll = modules.length > 0
    ;(modules || []).forEach((mod) => {
      const codes = (mod.functions || []).map((f) => f.code)
      const selected = codes.filter((code) => checkedSet.has(code))
      if (selected.length !== codes.length) groupAll = false
      if (selected.length > 0 && selected.length === codes.length) {
        keys.push(`module:${mod.moduleCode}`)
      }
      selected.forEach((code) => keys.push(code))
    })
    if (groupAll) {
      keys.push(`group:${group.groupName}`)
    }
  })
  return keys
}
