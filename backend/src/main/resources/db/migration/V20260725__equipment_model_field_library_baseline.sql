-- P1 字段库基线：初始化 equipment_model 模块及型号类别、数量单位字段选项
-- 前置：P0 已完成
-- 说明：所有插入均使用 IF NOT EXISTS 幂等处理，避免重复执行报错

-- 1. 注册 equipment_model 模块
INSERT INTO field_module (code, name, description, sort_order, is_enabled, is_system)
SELECT 'equipment_model', '设备型号库', '设备型号库业务字段', 999, 1, 1
WHERE NOT EXISTS (SELECT 1 FROM field_module WHERE code = 'equipment_model');

-- 2. 注册型号类别字段定义
INSERT INTO field_definition (module_code, code, name, description, control_type, sort_order, is_enabled, is_system)
SELECT 'equipment_model', 'equipment_model.category', '型号类别', '设备型号库类别', 'select', 1, 1, 1
WHERE NOT EXISTS (SELECT 1 FROM field_definition WHERE code = 'equipment_model.category');

-- 3. 确保数量单位字段定义存在（V20260329 已创建则跳过）
INSERT INTO field_definition (module_code, code, name, description, control_type, sort_order, is_enabled, is_system)
SELECT 'equipment', 'equipment.quantity_unit', '数量单位', '设备数量的计量单位', 'select', 3, 1, 1
WHERE NOT EXISTS (SELECT 1 FROM field_definition WHERE code = 'equipment.quantity_unit');

-- 4. 型号类别选项（与 P0 编码规范中显式映射表对齐）
INSERT INTO field_option (field_code, parent_id, depth, label, value, sort_order, is_enabled, is_default)
SELECT 'equipment_model.category', NULL, 0, '主机', '主机', 1, 1, 0
WHERE NOT EXISTS (SELECT 1 FROM field_option WHERE field_code = 'equipment_model.category' AND value = '主机');

INSERT INTO field_option (field_code, parent_id, depth, label, value, sort_order, is_enabled, is_default)
SELECT 'equipment_model.category', NULL, 0, '传动部件', '传动部件', 2, 1, 0
WHERE NOT EXISTS (SELECT 1 FROM field_option WHERE field_code = 'equipment_model.category' AND value = '传动部件');

INSERT INTO field_option (field_code, parent_id, depth, label, value, sort_order, is_enabled, is_default)
SELECT 'equipment_model.category', NULL, 0, '阀门', '阀门', 3, 1, 0
WHERE NOT EXISTS (SELECT 1 FROM field_option WHERE field_code = 'equipment_model.category' AND value = '阀门');

INSERT INTO field_option (field_code, parent_id, depth, label, value, sort_order, is_enabled, is_default)
SELECT 'equipment_model.category', NULL, 0, '泵', '泵', 4, 1, 0
WHERE NOT EXISTS (SELECT 1 FROM field_option WHERE field_code = 'equipment_model.category' AND value = '泵');

INSERT INTO field_option (field_code, parent_id, depth, label, value, sort_order, is_enabled, is_default)
SELECT 'equipment_model.category', NULL, 0, '电机', '电机', 5, 1, 0
WHERE NOT EXISTS (SELECT 1 FROM field_option WHERE field_code = 'equipment_model.category' AND value = '电机');

INSERT INTO field_option (field_code, parent_id, depth, label, value, sort_order, is_enabled, is_default)
SELECT 'equipment_model.category', NULL, 0, '减速机', '减速机', 6, 1, 0
WHERE NOT EXISTS (SELECT 1 FROM field_option WHERE field_code = 'equipment_model.category' AND value = '减速机');

INSERT INTO field_option (field_code, parent_id, depth, label, value, sort_order, is_enabled, is_default)
SELECT 'equipment_model.category', NULL, 0, '轴承', '轴承', 7, 1, 0
WHERE NOT EXISTS (SELECT 1 FROM field_option WHERE field_code = 'equipment_model.category' AND value = '轴承');

INSERT INTO field_option (field_code, parent_id, depth, label, value, sort_order, is_enabled, is_default)
SELECT 'equipment_model.category', NULL, 0, '空压机', '空压机', 8, 1, 0
WHERE NOT EXISTS (SELECT 1 FROM field_option WHERE field_code = 'equipment_model.category' AND value = '空压机');

INSERT INTO field_option (field_code, parent_id, depth, label, value, sort_order, is_enabled, is_default)
SELECT 'equipment_model.category', NULL, 0, '风机', '风机', 9, 1, 0
WHERE NOT EXISTS (SELECT 1 FROM field_option WHERE field_code = 'equipment_model.category' AND value = '风机');

INSERT INTO field_option (field_code, parent_id, depth, label, value, sort_order, is_enabled, is_default)
SELECT 'equipment_model.category', NULL, 0, '输送机', '输送机', 10, 1, 0
WHERE NOT EXISTS (SELECT 1 FROM field_option WHERE field_code = 'equipment_model.category' AND value = '输送机');

INSERT INTO field_option (field_code, parent_id, depth, label, value, sort_order, is_enabled, is_default)
SELECT 'equipment_model.category', NULL, 0, '液压站', '液压站', 11, 1, 0
WHERE NOT EXISTS (SELECT 1 FROM field_option WHERE field_code = 'equipment_model.category' AND value = '液压站');

INSERT INTO field_option (field_code, parent_id, depth, label, value, sort_order, is_enabled, is_default)
SELECT 'equipment_model.category', NULL, 0, '皮带机', '皮带机', 12, 1, 0
WHERE NOT EXISTS (SELECT 1 FROM field_option WHERE field_code = 'equipment_model.category' AND value = '皮带机');

INSERT INTO field_option (field_code, parent_id, depth, label, value, sort_order, is_enabled, is_default)
SELECT 'equipment_model.category', NULL, 0, '破碎机', '破碎机', 13, 1, 0
WHERE NOT EXISTS (SELECT 1 FROM field_option WHERE field_code = 'equipment_model.category' AND value = '破碎机');

INSERT INTO field_option (field_code, parent_id, depth, label, value, sort_order, is_enabled, is_default)
SELECT 'equipment_model.category', NULL, 0, '提升机', '提升机', 14, 1, 0
WHERE NOT EXISTS (SELECT 1 FROM field_option WHERE field_code = 'equipment_model.category' AND value = '提升机');

INSERT INTO field_option (field_code, parent_id, depth, label, value, sort_order, is_enabled, is_default)
SELECT 'equipment_model.category', NULL, 0, '回转窑', '回转窑', 15, 1, 0
WHERE NOT EXISTS (SELECT 1 FROM field_option WHERE field_code = 'equipment_model.category' AND value = '回转窑');

-- 5. 数量单位选项（与 equipment.quantity_unit 字段库对齐）
INSERT INTO field_option (field_code, parent_id, depth, label, value, sort_order, is_enabled, is_default)
SELECT 'equipment.quantity_unit', NULL, 0, '台', '台', 1, 1, 0
WHERE NOT EXISTS (SELECT 1 FROM field_option WHERE field_code = 'equipment.quantity_unit' AND value = '台');

INSERT INTO field_option (field_code, parent_id, depth, label, value, sort_order, is_enabled, is_default)
SELECT 'equipment.quantity_unit', NULL, 0, '套', '套', 2, 1, 0
WHERE NOT EXISTS (SELECT 1 FROM field_option WHERE field_code = 'equipment.quantity_unit' AND value = '套');

INSERT INTO field_option (field_code, parent_id, depth, label, value, sort_order, is_enabled, is_default)
SELECT 'equipment.quantity_unit', NULL, 0, '个', '个', 3, 1, 0
WHERE NOT EXISTS (SELECT 1 FROM field_option WHERE field_code = 'equipment.quantity_unit' AND value = '个');

INSERT INTO field_option (field_code, parent_id, depth, label, value, sort_order, is_enabled, is_default)
SELECT 'equipment.quantity_unit', NULL, 0, '米', '米', 4, 1, 0
WHERE NOT EXISTS (SELECT 1 FROM field_option WHERE field_code = 'equipment.quantity_unit' AND value = '米');

INSERT INTO field_option (field_code, parent_id, depth, label, value, sort_order, is_enabled, is_default)
SELECT 'equipment.quantity_unit', NULL, 0, '批', '批', 5, 1, 0
WHERE NOT EXISTS (SELECT 1 FROM field_option WHERE field_code = 'equipment.quantity_unit' AND value = '批');

INSERT INTO field_option (field_code, parent_id, depth, label, value, sort_order, is_enabled, is_default)
SELECT 'equipment.quantity_unit', NULL, 0, '组', '组', 6, 1, 0
WHERE NOT EXISTS (SELECT 1 FROM field_option WHERE field_code = 'equipment.quantity_unit' AND value = '组');

INSERT INTO field_option (field_code, parent_id, depth, label, value, sort_order, is_enabled, is_default)
SELECT 'equipment.quantity_unit', NULL, 0, '件', '件', 7, 1, 0
WHERE NOT EXISTS (SELECT 1 FROM field_option WHERE field_code = 'equipment.quantity_unit' AND value = '件');
