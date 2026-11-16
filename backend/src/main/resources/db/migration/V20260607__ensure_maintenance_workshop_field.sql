-- =====================================================
-- 确保 maintenance.workshop 字段库数据存在
-- 创建时间: 2026-06-07
-- 背景: 初始迁移 V20260329 只创建了 maintenance.category 和 maintenance.status，
--       maintenance.workshop 是手动创建的，且 drop_maintenance_tables.sql 删除了
--       maintenance 模块导致字段管理页面找不到车间字段。
-- 本迁移确保 maintenance 模块、workshop 字段定义和选项值存在。
-- =====================================================

-- 1. 确保 maintenance 模块存在
INSERT IGNORE INTO field_module (code, name, description, sort_order, is_enabled, is_system) VALUES
('maintenance', '维修管理', '大检修管理等字段（检修记录模块已移除）', 2, 1, 1);

-- 2. 确保 maintenance.workshop 字段定义存在
INSERT IGNORE INTO field_definition (module_code, code, name, description, control_type, sort_order, is_system) VALUES
('maintenance', 'maintenance.workshop', '车间', '大检修管理中使用的车间', 'select', 3, 1);

-- 3. 确保车间选项值存在（10个常见水泥厂车间）
INSERT IGNORE INTO field_option (field_code, label, value, sort_order, is_enabled) VALUES
('maintenance.workshop', '矿山车间', '矿山车间', 1, 1),
('maintenance.workshop', '生料车间', '生料车间', 2, 1),
('maintenance.workshop', '烧成车间', '烧成车间', 3, 1),
('maintenance.workshop', '制成车间', '制成车间', 4, 1),
('maintenance.workshop', '设备科安全', '设备科安全', 5, 1),
('maintenance.workshop', '余热发电车间', '余热发电车间', 6, 1),
('maintenance.workshop', '原料科', '原料科', 7, 1),
('maintenance.workshop', '质量控制', '质量控制', 8, 1),
('maintenance.workshop', '电气车间', '电气车间', 9, 1),
('maintenance.workshop', '公用车间', '公用车间', 10, 1);
