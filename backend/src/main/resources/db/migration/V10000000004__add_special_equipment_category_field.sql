-- 新增特种设备类别字段库，供「定检周期配置」页使用（定检周期配置已移至特种设备管理，只作用于特种设备）
-- 1. 字段定义：special_equipment.category（特种设备类别）
INSERT IGNORE INTO field_definition (module_code, code, name, description, control_type, sort_order, is_system) VALUES
('special_equipment', 'special_equipment.category', '特种设备类别', '储气罐、安全阀、压力表等特种设备类别', 'select', 4, 1);

-- 2. 选项值：储气罐 / 安全阀 / 压力表
INSERT IGNORE INTO field_option (field_code, label, value, sort_order, is_enabled) VALUES
('special_equipment.category', '储气罐', '储气罐', 1, 1),
('special_equipment.category', '安全阀', '安全阀', 2, 1),
('special_equipment.category', '压力表', '压力表', 3, 1);
