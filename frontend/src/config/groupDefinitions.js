/**
 * 标签页分组定义。
 *
 * 与侧边栏菜单结构保持一致，每个分组包含 key、中文名称、主题色。
 * 这些分组用于 Tab 工作台的组行渲染和"新建标签"下拉菜单的组织结构。
 */
export const GROUP_DEFINITIONS = {
  'dashboard-group': { key: 'dashboard-group', name: '系统概览', color: '#13c2c2' },
  'equipment-group': { key: 'equipment-group', name: '设备台账', color: '#1677ff' },
  'maintenance-group': { key: 'maintenance-group', name: '维护管理', color: '#52c41a' },
  'system-group': { key: 'system-group', name: '系统管理', color: '#722ed1' },
  'supplier-group': { key: 'supplier-group', name: '合作单位', color: '#fa8c16' },
  'contract-group': { key: 'contract-group', name: '合同管理', color: '#eb2f96' },
  'inspection-group': { key: 'inspection-group', name: '检查台账', color: '#13a8a8' },
  'special-equipment-group': { key: 'special-equipment-group', name: '特种设备管理', color: '#d4380d' },
};

/**
 * 根据 groupKey 获取分组定义。不存在时返回 null。
 *
 * @param {string} groupKey - 分组的唯一标识
 * @returns {{key: string, name: string, color: string} | null}
 */
export function getGroupDef(groupKey) {
  return GROUP_DEFINITIONS[groupKey] ?? null;
}
