-- 锅炉管理（单页重构）字段库补建
-- 背景：V10000000013 按用户要求删除了锅炉字段库配置（业务表和数据保留）；
--       现按新 Excel 台账重新启用锅炉模块，采用单页「台账 + 检验记录」结构。
-- 说明：只补回新模块实际使用的两个字段编码；boiler_internal_nature 不再使用，保持删除状态。

INSERT IGNORE INTO field_definition (module_code, code, name, description, control_type, sort_order, is_system) VALUES
('special_equipment', 'special_equipment.boiler_type', '锅炉类型', '水泥窑余热锅炉类型', 'select', 5, 1),
('special_equipment', 'special_equipment.boiler_inspection_type', '锅炉检验类型', '外部检验/内部检验/水压试验', 'select', 6, 1);

INSERT IGNORE INTO field_option (field_code, label, value, sort_order, is_enabled) VALUES
('special_equipment.boiler_type', '水泥窑AQC余热锅炉', '水泥窑AQC余热锅炉', 1, 1),
('special_equipment.boiler_type', '水泥窑SP卧式余热锅炉', '水泥窑SP卧式余热锅炉', 2, 1),
-- 现有 Excel 台账「设备品种」列取值，按用户决定原值保留
('special_equipment.boiler_type', '承压蒸汽锅炉', '承压蒸汽锅炉', 3, 1),
('special_equipment.boiler_inspection_type', '外部检验', '外部检验', 1, 1),
('special_equipment.boiler_inspection_type', '内部检验', '内部检验', 2, 1),
('special_equipment.boiler_inspection_type', '水压试验', '水压试验', 3, 1);

-- 定检周期配置页需要能选到「锅炉」类别（实际检验周期按每条检验记录中的月数计算）
INSERT IGNORE INTO field_option (field_code, label, value, sort_order, is_enabled) VALUES
('special_equipment.category', '锅炉', '锅炉', 5, 1);

-- Excel 有「投产日期」，旧 boiler 表无对应列，动态判列幂等新增（与 V11 写法一致）
SET @col_count = (SELECT COUNT(*) FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'boiler' AND COLUMN_NAME = 'put_into_use_date');
SET @sql = IF(@col_count = 0,
    'ALTER TABLE boiler ADD COLUMN put_into_use_date DATE NULL COMMENT ''投产日期'' AFTER manufacture_date',
    'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
